// Adapted from the upstream Browser Companion extension harness.
import { Services } from '../src/services.mjs';
import { arm, taskPlan } from '../src/task.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, cpSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { desktopGateway } from '../src/desktop-gateway.js';
import { puppeteer } from '../node_modules/chrome-devtools-mcp/build/src/third_party/index.js';

const temp = mkdtempSync(join(tmpdir(), 'uamb-web-'));
const profile = join(temp, 'profile');
const config = join(temp, 'config');
const web = resolve(process.env.WEB_DIR || 'web');
const ext = join(temp, 'extension');
mkdirSync(profile);
cpSync(join(web, 'extension'), ext, { recursive: true });
const manifest = JSON.parse(readFileSync(join(ext, 'manifest.json')));
assert.deepEqual(manifest.permissions.sort(), ['activeTab', 'nativeMessaging', 'scripting', 'storage']);
assert(!manifest.host_permissions && !manifest.content_scripts);
const reg = JSON.parse(execFileSync(process.execPath, [join(web, 'register-linux.mjs'),
  '--config-home', config, '--user-data-dir', profile]));
const server = createServer((req, res) => {
  res.setHeader('content-type', 'text/html');
  res.end(req.url === '/a' ? '<article><pre id="sample"></pre></article><textarea></textarea>' : '<div><p id="sample"></p></div><div contenteditable="true"></div>');
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
let browser, token;
const gateway = desktopGateway({
  runtime: () => process.execPath, entry: resolve(web, '../gateway.mjs'), changed() {},
  clipboard: { writeText: value => token = value, readText: () => token, clear: () => token = '' }
});
try {
  browser = await puppeteer.launch({ headless: true, pipe: true, enableExtensions: true, userDataDir: profile,
    executablePath: process.env.CHROME_PATH || '/usr/bin/chromium',
    env: { ...process.env, XDG_CONFIG_HOME: config, HOME: temp, CHROME_USER_DATA_DIR: profile },
    args: ['--enable-unsafe-extension-debugging', '--disable-background-networking','--disable-sync',
      ...(process.env.CI ? ['--no-sandbox'] : [])] });
  const id = await browser.installExtension(ext);
  assert.equal(id, reg.extensionId);
  const extension = (await browser.extensions()).get(id);
  const page = (await browser.pages())[0];
  const popup = await browser.newPage({ background: true });
  async function open(host, route, request) {
    await page.goto('http://' + host + ':' + server.address().port + route);
    await page.bringToFront();
    await page.evaluate(text => {
      const node = document.querySelector('#sample');
      node.textContent = text;
      const range = document.createRange();
      range.selectNodeContents(node);
      getSelection().addRange(range);
    }, JSON.stringify(request));
    // Exercise Chrome's actual activeTab permission without adding host permissions.
    await page.triggerExtensionAction(extension);
    await popup.goto('chrome-extension://' + id + '/popup.html');
    await popup.waitForFunction(() => !document.querySelector('#run').closest('section').hidden ||
      document.querySelector('#notice').textContent.length > 0, { polling: 100, timeout: 5000 });
  }
  const click = selector => popup.evaluate(s => document.querySelector(s).click(), selector);
  const read = selector => popup.$eval(selector, el => el.textContent);
  const diagnostic = { tool: 'local_terminal', arguments: { command: 'node_version' } };
  await open('127.0.0.1', '/a', diagnostic);
  assert.match(await read('#preview'), /node_version/);
  await click('#run');
  await popup.waitForFunction(() => !document.querySelector('#result').hidden ||
    document.querySelector('#notice').textContent.includes('未完成'), { polling: 100, timeout: 24000 });
  assert.equal(await popup.$eval('#value', el => el.value), process.version);
  await click('#insert');
  await page.waitForFunction(() => !!document.querySelector('textarea').value, { timeout: 5000 });
  assert.equal(await page.$eval('textarea', el => el.value), process.version);
  await click('#insert');
  await popup.waitForFunction(() => document.querySelector('#notice').textContent.includes('Copy manually'), { polling: 100, timeout: 5000 });
  await open('localhost', '/b', diagnostic);
  await page.evaluate(() => history.pushState({}, '', '/other'));
  await click('#run');
  await popup.waitForFunction(() => document.querySelector('#notice').textContent.includes('未完成'), { polling: 100, timeout: 5000 });
  await open('localhost', '/b', { tool: 'local_terminal', arguments: { command: 'pwd' } });
  assert.match(await read('#notice'), /Invalid/);
  const digest = data => createHash('sha256').update(data).digest('hex');
  const entry = join(temp, 'peer', 'demo.mjs');
  mkdirSync(join(temp, 'peer'));
  cpSync('tests/fixtures/approved.mjs', entry);
  const file = join(temp, 'registry.json');
  const data = JSON.stringify([{ name: 'demo', entry, sha256: digest(readFileSync(entry)), tools: ['echo'] }]);
  writeFileSync(file, data);
  const { url } = await gateway.shareTools({ file, digest: digest(data), tools: ['@demo.echo'] });
  gateway.copy();
  const echo = { tool: 'ext_demo__echo', arguments: { text: '通用' } };
  await open('localhost', '/b', echo);
  await popup.evaluate((url, token) => {
    document.querySelector('#url').value = url;
    document.querySelector('#token').value = token;
  }, url, token);
  await click('#run');
  await popup.waitForFunction(() => !document.querySelector('#result').hidden, { polling: 100, timeout: 24000 });
  assert.equal(JSON.parse(await popup.$eval('#value', el => el.value)).text, '通用');
  assert.equal(await popup.$eval('#token', el => el.value), '');
  assert(!await page.evaluate(token => document.body.innerText.includes(token), token));
  await click('#insert');
  await page.waitForFunction(() => document.querySelector('[contenteditable]').textContent.includes('通用'), { timeout: 5000 });
  // Start a scoped conversation. Reopen the popup between turns, as users do.
  const waitPopup = fn => popup.waitForFunction(fn, { polling: 100, timeout: 12000 });
  const runShared = async (key = token) => {
    await popup.evaluate((url, key) => {
      document.querySelector('#url').value = url;
      document.querySelector('#token').value = key;
      document.querySelector('#run').click();
    }, url, key);
    await waitPopup(() => !document.querySelector('#result').hidden ||
      document.querySelector('#notice').textContent.includes('未完成'));
    return popup.$eval('#value', el => el.value);
  };
  await click('#discover');
  const prompt = await runShared();
  assert(prompt.includes('ext_demo__echo') && !prompt.includes(token) && !prompt.includes(url));
  const first = prompt.match(/Turn ID: ([0-9a-f]+)/)[1];
  async function showRequest(turn, payload = echo) {
    await page.evaluate((id, echo) => {
      getSelection().removeAllRanges();
      const pre = document.createElement('pre');
      pre.textContent = 'Copy code';
      const code = document.createElement('code');
      code.textContent = JSON.stringify({ uamb: id, ...echo });
      pre.append(code);
      document.body.append(pre);
    }, turn, payload);
    await popup.reload();
    await waitPopup(() => !document.querySelector('#discover').disabled);
  }
  await click('#testHost');
  await waitPopup(() => !document.querySelector('#testHost').disabled);
  assert.match(await read('#hostStatus'), /Connected/);
  assert((await read('#turn')).includes(first.slice(0, 8)));
  console.log('Popup native diagnostic preserves linked turn OK');
  await showRequest(first);
  await showRequest(first);
  assert.match(await read('#notice'), /Select one/);
  assert(await popup.$eval('#panel', el => el.hidden));
  await page.evaluate(() => document.querySelector('pre').remove());
  await popup.reload();
  await waitPopup(() => !document.querySelector('#discover').disabled);
  assert.match(await read('#preview'), /ext_demo__echo/);
  assert.equal(await runShared('a'.repeat(64)), '');
  await popup.reload();
  await waitPopup(() => !document.querySelector('#discover').disabled);
  const result1 = JSON.parse(await runShared());
  assert.equal(result1.uambResult, first);
  assert.notEqual(result1.next, first);
  await popup.reload();
  await waitPopup(() => !document.querySelector('#discover').disabled);
  assert(await popup.$eval('#panel', el => el.hidden));
  // A second tab at the identical URL cannot inherit or destroy the first tab's turn.
  const checkpoints = () => popup.evaluate(() => chrome.storage.session.get(null));
  const before = await checkpoints();
  const record = Object.values(before).find(entry => entry.id === result1.next);
  assert(record);
  assert.deepEqual(Object.keys(record).sort(), ['binding', 'document', 'id', 'scope', 'tools', 'until']);
  for (const secret of [url, token, page.url(), result1.result, first]) assert(!JSON.stringify(before).includes(secret));
  const sibling = await browser.newPage();
  await sibling.goto(page.url());
  await sibling.reload();
  await sibling.bringToFront();
  await sibling.triggerExtensionAction(extension);
  await reopen();
  assert.equal(await read('#turn'), '');
  await click('#demo');
  await waitPopup(() => !document.querySelector('#result').hidden);
  assert.equal(Object.keys(await checkpoints()).length, 2);
  await sibling.close();
  await page.bringToFront();
  await popup.waitForFunction(async () => Object.keys(await chrome.storage.session.get(null)).length === 1,
    { polling: 100, timeout: 5000 });
  await page.reload();
  await showRequest(first);
  assert(await popup.$eval('#panel', el => el.hidden));
  assert.equal(Object.values(await checkpoints())[0].until, record.until);
  await showRequest(result1.next);
  assert(await popup.$eval('#run', el => el.disabled));
  await click('#confirmRoute');
  assert.equal(await popup.$eval('#run', el => el.disabled), false);
  const result2 = JSON.parse(await runShared());
  assert.equal(result2.uambResult, result1.next);
  assert.equal(Object.values(await checkpoints())[0].id, result2.next);
  console.log('Reload: separate same-URL tabs, close cleanup, expiry preserved, approval and rotation OK');
  assert.equal(JSON.parse(result2.result).text, '通用');
  await showRequest(result2.next);
  await page.evaluate(() => { document.body.dataset.accountId = 'changed'; });
  assert.equal(await runShared(), '');
  await page.reload();
  await showRequest(result2.next);
  assert(await popup.$eval('#panel', el => el.hidden));
  await click('#demo');
  await waitPopup(() => !document.querySelector('#result').hidden);
  const demo = (await popup.$eval('#value', el => el.value)).match(/Turn ID: ([0-9a-f]+)/)[1];
  await page.evaluate(() => {
    history.pushState({}, '', '/chat/new-id');
    document.body.dataset.conversationId = 'new-id';
  });
  await showRequest(demo, diagnostic);
  assert(await popup.$eval('#run', el => el.disabled));
  assert(!await popup.$eval('#route', el => el.hidden));
  await click('#confirmRoute');
  assert(!await popup.$eval('#run', el => el.disabled));
  await click('#run');
  await waitPopup(() => !document.querySelector('#result').hidden);
  assert.equal(JSON.parse(await popup.$eval('#value', el => el.value)).result, process.version);
  const draft = await popup.$eval('#value', el => el.value);
  await page.evaluate(() => {
    const draft = document.createElement('div');
    draft.id = 'draft';
    draft.setAttribute('contenteditable', '');
    draft.innerHTML = '<p><br></p>';
    document.body.append(draft);
  });
  await click('#insert');
  await waitPopup(() => document.querySelector('#notice').textContent.includes('Copy manually'));
  await page.focus('#draft');
  await click('#insert');
  await page.waitForFunction(() => !!document.querySelector('#draft').textContent, { timeout: 5000 });
  assert.equal(await page.$eval('#draft', el => el.textContent), draft);
  await page.evaluate(() => {
    const host = document.createElement('div');
    host.id = 'component';
    document.body.append(host);
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = '<textarea></textarea>';
    root.querySelector('textarea').focus();
  });
  await click('#insert');
  await page.waitForFunction(() => !!document.querySelector('#component').shadowRoot.querySelector('textarea').value, { timeout: 5000 });
  assert.equal(await page.$eval('#component', el => el.shadowRoot.querySelector('textarea').value), draft);
  await page.bringToFront();
  await page.evaluate(() => {
    document.querySelector('#component').remove();
    document.querySelector('#draft').remove();
    const editor = document.querySelector('textarea,[contenteditable]');
    editor.replaceWith(document.createElement('textarea'));
    if (!document.hasFocus()) throw Error('Fixture page lacks focus');
    document.querySelector('textarea').onfocus = event => { event.target.value = 'saved draft'; };
  });
  await click('#insert');
  await waitPopup(() => document.querySelector('#notice').textContent.includes('Copy manually'));
  assert.equal(await page.$eval('textarea', el => el.value), 'saved draft');
  const raw = JSON.stringify({ uamb: JSON.parse(draft).next, ...diagnostic });
  async function reopen() {
    await popup.reload();
    await waitPopup(() => !document.querySelector('#discover').disabled);
  }
  await page.evaluate(raw => {
    getSelection().removeAllRanges();
    const el = document.createElement('p');
    el.id = 'plain';
    el.textContent = raw;
    document.body.append(el);
    const hidden = el.cloneNode(true);
    hidden.id = 'hidden';
    hidden.setAttribute('aria-hidden', 'true');
    document.body.append(hidden);
  }, raw);
  await reopen();
  assert.equal(await popup.$eval('#source', el => el.value), raw);
  await page.evaluate(raw => {
    const div = document.createElement('div');
    div.style.whiteSpace = 'pre-wrap';
    div.textContent = '```json\n' + raw + '\n```';
    document.body.append(div);
  }, raw);
  await reopen();
  assert.match(await read('#notice'), /Select one/);
  await page.$eval('#plain', el => el.remove());
  await reopen();
  assert.equal(await popup.$eval('#source', el => el.value), raw);
  assert.equal(await popup.$eval('#run', el => el.disabled), false);
  console.log('Plain and fenced JSON, ambiguity, focused shadow editor and restored draft OK');
  await page.evaluate(() => history.pushState({}, '', '/chat/different'));
  await showRequest(JSON.parse(draft).next, diagnostic);
  assert(await popup.$eval('#panel', el => el.hidden));
  await click('#demo');
  await waitPopup(() => !document.querySelector('#result').hidden);
  const blocked = (await popup.$eval('#value', el => el.value)).match(/Turn ID: ([0-9a-f]+)/)[1];
  await page.evaluate(() => {
    document.body.dataset.accountId = 'other';
    history.pushState({}, '', '/chat/second-id');
  });
  await showRequest(blocked, diagnostic);
  assert(await popup.$eval('#panel', el => el.hidden));
  assert(await popup.$eval('#route', el => el.hidden));
  console.log('Route recovery: initial confirmation, later route denial, account change, editor fallback OK');
  await click('#demo');
  await waitPopup(() => !document.querySelector('#result').hidden);
  await click('#end');
  await waitPopup(() => document.querySelector('#end').hidden && !document.querySelector('#discover').disabled);
  assert.deepEqual(await checkpoints(), {});
  // Identical URL with a different account must fail even on a genuine reload.
  await page.reload();
  await reopen();
  await click('#demo');
  await waitPopup(() => !document.querySelector('#result').hidden);
  const accountTurn = Object.values(await checkpoints())[0].id;
  await page.reload();
  await page.evaluate(() => { document.body.dataset.accountId = 'different'; });
  await showRequest(accountTurn, diagnostic);
  assert.deepEqual(await checkpoints(), {});
  assert(await popup.$eval('#panel', el => el.hidden));
  await click('#demo');
  await waitPopup(() => !document.querySelector('#result').hidden);
  const expired = await popup.evaluate(async () => {
    const [[key, record]] = Object.entries(await chrome.storage.session.get(null));
    await chrome.storage.session.set({ [key]: { ...record, until: Date.now() - 1 } });
    return record.id;
  });
  await page.reload();
  await page.evaluate(() => { document.body.dataset.accountId = 'different'; });
  await showRequest(expired, diagnostic);
  assert.deepEqual(await checkpoints(), {});
  assert(await popup.$eval('#panel', el => el.hidden));
  console.log('Reload denial: explicit end, account marker mismatch and expired checkpoint OK');
  console.log('Linked turns: discovery, rotation, token binding, replay denial, account marker and reload OK');
  await open('localhost', '/b', diagnostic);
  await page.bringToFront();
  await page.evaluate(() => {
    document.body.innerHTML = '<form><div contenteditable="true" style="white-space:pre-wrap"><p><br></p></div><button type="button" data-testid="send-button">发送</button></form><form><button type="submit">Other</button></form>';
    document.execCommand('defaultParagraphSeparator',false,'p');
    window.sent = [];
    window.inputs = window.clicks = 0;
    // The composer remounts during every insertion. The second and third
    // messages are already submitted, including a synchronous assistant reply.
    document.addEventListener('input', event=>{
      const el = event.target;
      if (!el.isContentEditable) return;
      const next = el.cloneNode(true);
      el.replaceWith(next);
      window.inputs++;
      if (window.inputs > 1) submit(next);
    });
    document.querySelector('button').onclick = () => {
      window.clicks++;
      submit(document.querySelector('[contenteditable]'));
    };
    function submit(el) {
      const text = [...el.children].map(p=>p.innerText).join('\n');
      if (!window.sent.length) window.hasExtraBreaks = el.innerText !== text && el.querySelectorAll('p').length>1;
      window.sent.push(text);
      if (window.sent.length===2) {
        // Keep a matching, sendable draft until the outgoing bubble appears.
        const user = document.createElement('article');
        user.dataset.messageAuthorRole='user';
        user.textContent=text;
        document.body.append(user);
        setTimeout(()=>{el.innerHTML='<p><br></p>';},500);
      } else el.innerHTML = '<p><br></p>';
      const uamb = window.sent.length === 1 ? text.match(/本轮编号 ([a-f0-9]{32})/)[1] : JSON.parse(text).next;
      const reply = document.createElement('article');
      reply.dataset.role = 'assistant';
      reply.textContent = JSON.stringify(window.sent.length<3 ?
        {uamb,tool:'demo/echo',arguments:{text:'轮次'+window.sent.length}} : {uamb,done:true,answer:'完成'});
      if (window.sent.length===2) setTimeout(()=>document.body.append(reply),600);
      else document.body.append(reply);
    }
  });
  const services = new Services(process.execPath);
  const previous = process.env.HOME;
  process.env.HOME = temp;
  try {
    await services.start({name:'demo',command:'node',args:[entry]});
    const grants = services.grant(['demo/echo']);
    const plan = taskPlan({href:page.url(),limit:2,prompt:'两次 echo'},grants);
    let finish;
    const done = new Promise(resolve=>{finish=resolve;});
    const task = await arm(plan,grants,(text,end)=>{console.log('AUTO',text); if(end)finish(text);});
    const deadline = setTimeout(()=>task.stop('超时'),25000);
    await popup.evaluate(()=>document.querySelector('#automatic').click());
    const reason = await done;
    clearTimeout(deadline);
    assert.equal(reason,'已完成');
    const sent = await page.evaluate(()=>window.sent);
    assert.equal(sent.length,3);
    assert(await page.evaluate(()=>window.hasExtraBreaks));
    assert.deepEqual(await page.evaluate(()=>[window.inputs,window.clicks]),[3,1]);
    console.log('AUTO remount: 3 inserts, 1 click, 2 site submissions');
    const initial = sent[0].match(/本轮编号 ([a-f0-9]{32})/)[1];
    const [one,two] = sent.slice(1).map(JSON.parse);
    assert.equal(one.uambResult,initial);
    assert.equal(two.uambResult,one.next);
    assert.equal(new Set([initial,one.next,two.next]).size,3);
    assert(!sent[0].includes('private'));
    assert.equal(JSON.parse(JSON.parse(sent[2]).result).text,'轮次2');
    console.log('AUTO browser + native + stdio two calls and completion OK');
    // Real Chrome + extension + native transport; the conversation alone is synthetic.
    const folder=join(temp,'workspace030');
    mkdirSync(folder);
    const phrase='晴空 '+crypto.randomUUID().slice(0,8);
    writeFileSync(join(folder,'hello.txt'),phrase);
    const {manager}=await import('../src/automation.mjs');
    const desktop=manager({runtime:process.execPath,base:resolve('src'),storage:temp,
      notify:()=>{},choose:async()=>folder,confirm:async()=>true,stopGateway:async()=>{}});
    try {
      await desktop.dispatch('workspace');
      await open('localhost','/a',diagnostic);
      await page.bringToFront();
      await page.evaluate(()=>{
        document.body.innerHTML='<form><textarea id="prompt-textarea"></textarea><button type="button" data-testid="send-button">发送</button></form>';
        window.clicks=0;
        const box=document.querySelector('textarea');
        document.querySelector('button').onclick=()=>{
          const text=box.value;
          const i=++window.clicks;
          // The first acknowledgement arrives after the first confirmation probe.
          setTimeout(()=>{
            box.value='';
            const user=document.createElement('article');
            user.dataset.messageAuthorRole='user';
            user.textContent=text;
            document.body.append(user);
            const result=i>1?JSON.parse(text):null;
            const uamb=result?result.next:text.match(/本轮编号 ([a-f0-9]{32})/)[1];
            if(i===2 && !result.result.includes('hello.txt')) throw Error('list failed');
            const request=i===1?{uamb,tool:'workspace/list',arguments:{path:'.'}}:
              i===2?{uamb,tool:'workspace/read',arguments:{path:'hello.txt'}}:
              {uamb,done:true,answer:result.result};
            const reply=document.createElement('article');
            reply.dataset.messageAuthorRole='assistant';
            reply.innerHTML='<pre><button>Copy</button><div class="cm-content"></div></pre>';
            for (const line of JSON.stringify(request,null,2).split('\n')) {
              const div=document.createElement('div');
              div.className='cm-line';div.textContent=line;
              reply.querySelector('.cm-content').append(div);
            }
            document.body.append(reply);
            const tail=document.createElement('article');
            tail.dataset.messageAuthorRole='assistant';
            tail.innerHTML='<br>';
            document.body.append(tail);
          },i===1?1100:50);
        };
      });
      await desktop.dispatch('arm',{href:page.url(),limit:2,tools:['workspace/list','workspace/read'],
        prompt:'先列出根目录，再读取 hello.txt，最后准确返回文件中的短语'});
      await click('#automatic');
      let state;
      for(let i=0;i<80;i++){
        await new Promise(resolve=>setTimeout(resolve,400));
        state=await desktop.dispatch('state');
        if(!state.active)break;
      }
      const events=state.logs.map(e=>e.message);
      console.log('CHROME FIXTURE',events);
      assert(events.some(m=>m.includes('输入框仍有草稿')));
      assert.equal(events.filter(m=>m.includes('本机已收到匹配消息')).length,3);
      assert.deepEqual(events.filter(m=>m.startsWith('执行 ')),['执行 1 · workspace/list','执行 2 · workspace/read']);
      assert.equal(await page.evaluate(()=>window.clicks),3);
      assert.equal(state.answer,phrase);
      assert(!events.join('').includes(phrase));
      console.log('CHROME FIXTURE desktop answer matches random hello.txt phrase');
    } finally { await desktop.stop(); }
  } finally {
    await services.close();
    process.env.HOME = previous;
  }
  await open('localhost','/b',diagnostic);
  const other = await browser.newPage();
  await other.bringToFront();
  await click('#run');
  await popup.waitForFunction(() => document.querySelector('#notice').textContent.includes('未完成'), { polling: 100, timeout: 5000 });
  console.log('Chromium: two origins, two editors, native stdio and HTTP, tab and route changes, denial OK');
} catch (error) {
  if (browser) for (const p of await browser.pages()) if (p.url().startsWith('chrome-extension://')) {
    console.log(await p.evaluate(() => [document.querySelector('#notice')?.textContent, document.querySelector('#notice')?.dataset.failure]));
  }
  throw error;
} finally {
  await gateway.stop();
  await browser?.close();
  server.close();
  rmSync(temp, { recursive: true, force: true });
}
