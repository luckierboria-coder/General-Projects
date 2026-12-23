import { validate, connection } from './request.mjs';
import { pageTurn, instructions } from './turn.mjs';
const $ = id => document.getElementById(id);
const status = text => { $('notice').textContent = text; };
let page, request, port, timer;
async function current(op = 'check', input = {}) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (page && tab.id !== page.tab) throw Error('Tab changed');
  const key = 'turn:' + tab.id;
  return navigator.locks.request(key, async () => {
    const store = chrome.storage.session;
    const saved = (await store.get(key))[key];
    async function inject(action, args, previous = page) {
      const [frame] = await chrome.scripting.executeScript({
        target: previous ? { tabId: tab.id, documentIds: [previous.document] } : { tabId: tab.id },
        args: [action, { ...args, epoch: previous?.epoch || null }], func: pageTurn
      });
      if (!frame.result) throw Error('Session changed');
      return { ...frame.result, tab: tab.id, document: frame.documentId };
    }
    if (op === 'claim' && (!saved || saved.id !== input.id || saved.document !== page.document ||
        saved.until <= Date.now()))
      throw Error('Expired turn');
    let now;
    try {
      now = await inject(op, input);
    } catch (error) {
      if (saved && saved.document === page?.document && saved.id === page?.id &&
          op !== 'claim') await store.remove(key);
      // Wrong credentials must not consume an unused turn. Check for context loss.
      if (op === 'claim') {
        const check = await inject('check', {}).catch(() => null);
        if (check?.id !== saved.id) await store.remove(key);
      }
      throw error;
    }
    if (op === 'open' && now.id && (now.id !== saved?.id || now.document !== saved.document)) {
      // A history-cache document cannot revive a superseded or spent turn.
      await inject('end', {}, now);
      now = await inject('open', {});
    }
    if (op === 'open' && saved && !now.id) {
      if (now.reload && now.document !== saved.document && saved.until > Date.now() &&
          saved.scope === await digest(now.context)) {
        now = await inject('restore', saved, now);
      } else {
        await store.remove(key);
      }
    }
    if (op === 'claim' || (op === 'end' && saved?.document === page.document && saved.id === page.id)) {
      // No native call starts until the old checkpoint has been consumed.
      await store.remove(key);
    } else if (op === 'begin' || (op === 'open' && now.id && now.document !== saved.document) ||
               (op === 'complete' && now.id === input.id && !saved)) {
      const { id, tools, binding, until, document } = now;
      await store.set({ [key]: { id, tools, binding, until, document, scope: await digest(now.context) } });
    }
    return now;
  });
}
function showTurn() {
  $('end').hidden = !page.id;
  $('turn').textContent = page.id ? '当前轮次 / Turn · ' + page.id.slice(0, 8) : '';
}
function binding(message) {
  return digest(message.url + ' ' + message.token);
}
async function digest(text) {
  const data = new TextEncoder().encode(text);
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].join('.');
}
function reset() {
  clearTimeout(timer);
  port?.disconnect();
  port = request = undefined;
  $('token').value = $('value').value = '';
  $('route').hidden = $('panel').hidden = $('result').hidden = true;
  $('confirmRoute').checked = false;
  $('source').disabled = $('review').disabled = $('discover').disabled = $('demo').disabled = $('end').disabled = false;
  $('run').textContent = '确认执行一次 / Run once';
}
function review() {
  reset();
  try {
    const candidate = JSON.parse($('source').value);
    const turn = candidate.uamb;
    if (turn !== undefined) {
      if (!page.id || turn !== page.id || !page.tools.includes(candidate.tool)) throw Error();
      delete candidate.uamb;
    } else if (page.id) throw Error();
    $('credentials').hidden = validate(candidate) === 'diagnostic';
    $('preview').textContent = JSON.stringify(candidate, null, 2);
    request = { candidate, turn };
    $('panel').hidden = $('run').disabled = false;
    $('route').hidden = !page.resume;
    $('run').disabled = page.resume;
    status('仅在信任请求时执行。Run only trusted requests.');
  } catch { status('请求无效或工具未支持 / Invalid or unsupported request'); }
}
$('demo').onclick = async () => {
  reset();
  $('demo').disabled = $('discover').disabled = $('review').disabled = $('source').disabled = $('end').disabled = true;
  try {
    page = await current('begin', { previous: page.id || '', tools: ['local_terminal'], binding: 'diagnostic' });
    $('source').value = '';
    showTurn();
    $('value').value = instructions(page.id, [{
      name: 'local_terminal', fields: [{ key: 'command', type: 'string', required: true, const: 'node_version' }]
    }]) + '\nPlease request the Node version using this tool now.';
    $('result').hidden = false;
    status('演示仅允许查询 Node 版本。Send the draft to try the version check.');
  } catch { status('请重新打开扩展。Reopen the popup.'); }
  finally { $('demo').disabled = $('discover').disabled = $('review').disabled = $('source').disabled = $('end').disabled = false; }
};
$('discover').onclick = () => {
  reset();
  $('source').value = '';
  $('credentials').hidden = $('panel').hidden = $('run').disabled = false;
  $('preview').textContent = '读取已授权工具及参数概要，开始新会话。不会调用工具。\nList authorized tools and start a new session. No tool call.';
  $('run').textContent = '读取清单 / List tools';
  request = { listing: true };
  status('清单生成后请审核再分享。Review before sharing.');
};
$('end').onclick = async () => {
  try { await current('end'); } catch { /* stale context */ }
  location.reload();
};
$('confirmRoute').onchange = () => {
  if (!$('source').disabled) $('run').disabled = !$('confirmRoute').checked;
};
$('review').onclick = review;
$('source').oninput = () => { reset(); status(''); };
$('cancel').onclick = () => { reset(); status('已取消，不会重试。已执行的操作无法撤回。Cancelled. No retry.'); };
$('run').onclick = async () => {
  const pending = request;
  if (!pending) return;
  $('run').disabled = $('discover').disabled = $('demo').disabled = $('end').disabled = $('review').disabled = $('source').disabled = true;
  let stage = 'context';
  const fail = () => {
    if (request !== pending) return;
    reset();
    $('notice').dataset.failure = stage;
    status(pending.turn && page.id !== pending.turn
      ? '未完成，请核实执行结果后重新生成清单。Check outcome before starting a new session.'
      : '未完成，请检查页面、连接和执行状态再重试。Check page, connection and outcome before retrying.');
  };
  try {
    const message = pending.listing ? { action: 'list' } : { request: pending.candidate };
    if (pending.listing || validate(pending.candidate) === 'shared') {
      message.url = $('url').value.trim();
      message.token = $('token').value.trim();
      connection(message.url, message.token);
    }
    const key = message.token ? await binding(message) : 'diagnostic';
    if (request !== pending) return;
    const now = pending.turn
      ? await current('claim', { id: pending.turn, tool: pending.candidate.tool, binding: key, confirmRoute: $('confirmRoute').checked })
      : await current();
    if (pending.turn) { page = now; showTurn(); }
    if (request !== pending || now.id !== page.id) return fail();
    $('token').value = '';
    status('执行中 / Running…');
    timer = setTimeout(fail, 22000);
    stage = 'host';
    port = chrome.runtime.connectNative('org.uamb.web');
    port.onDisconnect.addListener(() => { void chrome.runtime.lastError; fail(); });
    port.onMessage.addListener(async reply => {
      try {
        if (!reply.ok || request !== pending) return fail();
        stage = 'result context';
        const state = pending.turn ? await current('complete', { id: page.id }) : await current();
        if (state.id !== page.id || request !== pending) return fail();
        let value = reply.value;
        if (pending.listing) {
          stage = 'session start';
          page = await current('begin', { previous: page.id || '', tools: reply.tools.map(t => t.name), binding: key });
          showTurn();
          value = instructions(page.id, reply.tools);
        } else if (pending.turn) {
          value = JSON.stringify({ uambResult: pending.turn, tool: pending.candidate.tool, result: value, next: page.id });
        }
        if (request !== pending) return;
        reset();
        $('value').value = value;
        $('result').hidden = false;
        status('结果仅在扩展中显示 / Result stays in this popup');
      } catch { fail(); }
    });
    port.postMessage(message);
  } catch { fail(); }
};
$('insert').onclick = async () => {
  try {
    const now = await current();
    if (now.id !== page.id) throw Error();
    const [frame] = await chrome.scripting.executeScript({
      target: { tabId: page.tab, documentIds: [page.document] },
      args: [page.epoch, page.id || null, $('value').value],
      func: (epoch, turn, value) => {
        const state = globalThis.__uambTurn;
        const valid = () => state?.epoch === epoch && (state.id || null) === turn &&
          state.until >= Date.now() && state.anchor === (document.querySelector('main,[role=main]') || document.body) &&
          ['data-account-id','data-conversation-id','data-session-id'].every((key, i) => {
            const el = document.querySelector('[' + key + ']');
            return state.markers[i][0] === el && state.markers[i][1] === el?.getAttribute(key);
          });
        if (!valid()) return false;
        const href = state.href;
        if (!value || location.href !== href || document.visibilityState !== 'visible') return false;
        const selector = 'textarea,[contenteditable=""],[contenteditable="true"],[contenteditable="plaintext-only"]';
        const focused = () => {
          let node = document.activeElement;
          while (node?.shadowRoot?.activeElement) node = node.shadowRoot.activeElement;
          return node;
        };
        const eligible = el => {
          for (let n = el; n; n = n.getRootNode().host) {
            if (n.closest('[inert],[aria-hidden=true],[aria-disabled=true],[aria-readonly=true]')) return false;
          }
          return el.isConnected && !el.matches(':disabled,[readonly]') &&
            el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) &&
            el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0;
        };
        const active = focused();
        // Within a web component only the explicitly focused editor is eligible.
        let el = active?.matches(selector) ? active : null;
        if (!el) {
          if (active !== document.body && active !== document.documentElement) return false;
          const editors = [...document.querySelectorAll(selector)].filter(eligible);
          if (editors.length !== 1) return false;
          el = editors[0];
        }
        const empty = () => eligible(el) && !el.querySelector('img,video,audio,iframe,svg,[contenteditable=false]') &&
          !(el instanceof HTMLTextAreaElement ? el.value : el.textContent);
        if (!empty()) return false;
        el.focus();
        // Focus handlers can restore drafts or switch conversations synchronously.
        if (!valid() || focused() !== el || location.href !== href || !empty()) return false;
        return document.execCommand('insertText', false, value);
      }
    });
    if (!frame.result) throw Error();
    status('已填入，请自行检查。Draft inserted. Review before sending.');
  } catch { status('请先聚焦空白编辑框，或手动复制。Copy manually instead.'); }
};
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('value').value);
    status('已复制 / Copied');
  } catch { $('value').select(); status('请手动复制 / Copy manually'); }
};
$('review').disabled = $('source').disabled = true;
try {
  page = await current('open');
  showTurn();
  $('origin').textContent = page.origin;
  $('source').value = page.selection || page.detected || '';
  reset();
  if ($('source').value) review();
  else if (page.resume && !page.ambiguous) status('请确认同一账号与对话，再检查本轮请求。Verify the account and conversation before reviewing.');
  else if (page.ambiguous) status('本轮有多个请求，请选中其中一个。Select one matching request.');
} catch { status('无法访问当前页面 / This page is unavailable'); }

// Independent of page access and linked turns. Never send page data to this diagnostic.
$('testHost').onclick = async () => {
  $('testHost').disabled = true;
  $('hostStatus').textContent = '正在检测 / Testing…';
  try {
    const reply = await chrome.runtime.sendNativeMessage('org.uamb.web', {
      request: { tool: 'local_terminal', arguments: { command: 'node_version' } }
    });
    if (!reply?.ok || !/^v\d+\.\d+\.\d+$/.test(reply.value)) throw Error('Diagnostic failed');
    $('hostStatus').textContent = '本机通信正常 / Connected · Node ' + reply.value;
  } catch {
    $('hostStatus').textContent = '连接失败，请核对注册、扩展 ID 和 Node.js。 / Check registration, extension ID and Node.js.';
  } finally { $('testHost').disabled = false; }
};
$('automatic').onclick = () => chrome.runtime.sendMessage('uamb-task').catch(()=>{});
