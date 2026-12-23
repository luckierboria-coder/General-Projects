// Run only on a disposable GitHub-hosted Windows worker.
import { puppeteer } from '../node_modules/chrome-devtools-mcp/build/src/third_party/index.js';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { mkdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';

if (process.platform !== 'win32' || process.env.GITHUB_ACTIONS !== 'true') throw Error('Windows CI only');
const web = resolve(process.env.WEB_DIR || 'web');
const edge = join(process.env['ProgramFiles(x86)'], 'Microsoft/Edge/Application/msedge.exe');
const profile = mkdtempSync(join(tmpdir(), 'uamb-edge-'));
const key = 'HKCU\\Software\\Microsoft\\Edge\\NativeMessagingHosts\\org.uamb.web';
let browser;
try {
  const record = JSON.parse(execFileSync(process.execPath, [join(web, 'register-windows.mjs'), '--edge']));
  assert.equal(record.registered, true);
  browser = await puppeteer.launch({ executablePath: edge, userDataDir: profile,
    headless: true, pipe: true, enableExtensions: true,
    args: ['--enable-unsafe-extension-debugging', '--disable-background-networking', '--disable-sync'] });
  console.log('Edge runtime', await browser.version());
  const id = await browser.installExtension(join(web, 'extension'));
  assert.equal(id, record.extensionId);
  const popup = await browser.newPage();
  await popup.goto('chrome-extension://' + id + '/popup.html');
  await popup.click('#testHost');
  await popup.waitForFunction(() => !document.querySelector('#testHost').disabled);
  const status = await popup.$eval('#hostStatus', el => el.textContent);
  assert(status.includes('Connected') && status.endsWith(process.version), status);
  console.log('Edge extension to native Node diagnostic passed', process.version);
  if (process.env.PACKAGED_TEST === '1') {
  // Exercise the packaged manager, native host, extension and embedded runtime together.
  const base = join(web,'../src');
  const runtime = join(web,'../../node-runtime/node.exe');
  const {manager} = await import(pathToFileURL(join(base,'automation.mjs')).href);
  const folder=join(profile,'project');
  mkdirSync(folder);
  writeFileSync(join(folder,'example.txt'),'hello from Windows');
  const {default:{aiClient}}=await import(pathToFileURL(join(base,'ai-client.js')).href);
  const storage=join(profile,'state');
  mkdirSync(storage);
  const original=aiClient({base:join(web,'..'),runtime:()=>runtime,storage,
    settings:async()=>({roots:[{name:'project',path:folder,mode:'read-only'}]}),confirm:async()=>true});
  const desktop=manager({runtime,base,storage,original,confirm:async()=>true,
    notify:()=>{},choose:async()=>folder,stopGateway:async()=>{}});
  const server = createServer((_req,res)=>{
    res.setHeader('content-type','text/html;charset=utf-8');
    res.end('<textarea></textarea><button class="send-button">发送</button>');
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  try {
    const href='http://127.0.0.1:'+server.address().port+'/chat';
    const page=await browser.newPage();
    await page.goto(href);
    await page.evaluate(()=>{
      window.turns=[];
      window.clicks=0;
      document.addEventListener('input',event=>{
        const next=event.target.cloneNode(true);
        next.value=event.target.value;
        event.target.replaceWith(next);
        // Host sends the initial task during input, before UAMB's first check.
        if (!window.turns.length) submit();
      });
      document.querySelector('button').onclick=()=>{window.clicks++;submit();};
      function submit(){
        const box=document.querySelector('textarea');
        const message=box.value;
        box.value='';
        const i=window.turns.push(message);
        const uamb=i===1?message.match(/本轮编号 ([a-f0-9]{32})/)[1]:JSON.parse(message).next;
        const reply=document.createElement('article');
        reply.dataset.messageAuthorRole='assistant';
        reply.textContent=JSON.stringify(i===1?{uamb,tool:'local/list_files',arguments:{root:'project',path:'.'}}:
          i===2?{uamb,tool:'local/read_file',arguments:{root:'project',path:'example.txt'}}:{uamb,done:true,answer:'完成'});
        document.body.append(reply);
      };
    });
    await desktop.dispatch('originalLocal');
    await desktop.dispatch('arm',{href,prompt:'列目录并读文件',tools:['local/list_files','local/read_file'],limit:2});
    await page.bringToFront();
    const extension = (await browser.extensions()).get(id);
    await page.triggerExtensionAction(extension);
    await popup.evaluate(()=>document.querySelector('#automatic').click());
    let state;
    for (let i=0;i<80;i++) {
      state=await desktop.dispatch('state');
      if (!state.active) break;
      await new Promise(r=>setTimeout(r,400));
    }
    console.log('Edge automation events',state.logs.map(e=>e.message));
    assert.equal(state.logs.at(-1).message,'已完成');
    assert.equal(state.answer,'完成');
    const turns=await page.evaluate(()=>window.turns);
    assert.equal(turns.length,3);
    assert.equal(await page.evaluate(()=>window.clicks),2);
    console.log('Edge first task auto-submitted, only two result clicks');
    assert.match(JSON.parse(turns[1]).result,/example.txt/);
    assert.equal(JSON.parse(turns[2]).result,'hello from Windows');
    console.log('Edge packaged two-tool automation passed');
  } finally {
    await desktop.stop();
    server.close();
  }
  }
} finally {
  await browser?.close();
  execFileSync('reg.exe', ['delete', key, '/f']);
  rmSync(profile, {recursive:true, force:true, maxRetries:5});
}
