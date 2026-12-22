import { validate, connection } from './request.mjs';
const $ = id => document.getElementById(id);
const status = text => { $('notice').textContent = text; };
let page, request, port, timer;
async function current(read) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const [frame] = await chrome.scripting.executeScript({
    target: { tabId: tab.id }, args: [read],
    func: read => {
      if (!['http:', 'https:'].includes(location.protocol)) return null;
      const selection = read ? window.getSelection()?.toString() : '';
      return { href: location.href, selection: selection?.length <= 4096 ? selection : '' };
    }
  });
  if (!frame.result) throw Error();
  return { ...frame.result, tab: tab.id, document: frame.documentId };
}
function reset() {
  clearTimeout(timer);
  port?.disconnect();
  port = request = undefined;
  $('token').value = $('value').value = '';
  $('panel').hidden = $('result').hidden = true;
  $('source').disabled = $('review').disabled = false;
}
function review() {
  reset();
  try {
    const candidate = JSON.parse($('source').value);
    $('credentials').hidden = validate(candidate) === 'diagnostic';
    $('preview').textContent = JSON.stringify(candidate, null, 2);
    request = candidate;
    $('panel').hidden = $('run').disabled = false;
    status('仅在信任请求时执行。Run only trusted requests.');
  } catch { status('请求无效或工具未支持 / Invalid or unsupported request'); }
}
$('review').onclick = review;
$('source').oninput = () => { reset(); status(''); };
$('cancel').onclick = () => { reset(); status('已取消，不会重试。已执行的操作无法撤回。Cancelled. No retry.'); };
$('run').onclick = async () => {
  const pending = request;
  if (!pending) return;
  $('run').disabled = $('review').disabled = $('source').disabled = true;
  const fail = () => {
    if (request !== pending) return;
    reset();
    status('未完成，请检查页面、连接和执行状态再重试。Check page, connection and outcome before retrying.');
  };
  const samePage = async () => {
    const now = await current(false);
    return request === pending && now.tab === page.tab && now.document === page.document && now.href === page.href;
  };
  try {
    if (!await samePage()) return fail();
    const message = { request: pending };
    if (validate(pending) === 'shared') {
      message.url = $('url').value.trim();
      message.token = $('token').value.trim();
      connection(message.url, message.token);
    }
    $('token').value = '';
    status('执行中 / Running…');
    timer = setTimeout(fail, 22000);
    port = chrome.runtime.connectNative('org.uamb.web');
    port.onDisconnect.addListener(() => { void chrome.runtime.lastError; fail(); });
    port.onMessage.addListener(async reply => {
      try {
        if (!reply.ok || !await samePage()) return fail();
        reset();
        $('value').value = reply.value;
        $('result').hidden = false;
        status('结果仅在扩展中显示 / Result stays in this popup');
      } catch { fail(); }
    });
    port.postMessage(message);
  } catch { fail(); }
};
$('insert').onclick = async () => {
  try {
    const now = await current(false);
    if (now.tab !== page.tab || now.href !== page.href || now.document !== page.document) throw Error();
    const [frame] = await chrome.scripting.executeScript({
      target: { tabId: page.tab, documentIds: [page.document] },
      args: [page.href, $('value').value],
      func: (href, value) => {
        if (!value || location.href !== href || document.visibilityState !== 'visible') return false;
        const editors = [...document.querySelectorAll('textarea,[contenteditable="true"],[contenteditable="plaintext-only"]')]
          .filter(el => el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) &&
            el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0);
        if (editors.length !== 1) return false;
        const el = editors[0];
        if (el.matches(':disabled,[readonly],[aria-disabled=true]') ||
            (el instanceof HTMLTextAreaElement ? el.value : el.textContent)) return false;
        el.focus();
        if (document.activeElement !== el || location.href !== href) return false;
        return document.execCommand('insertText', false, value);
      }
    });
    if (!frame.result) throw Error();
    status('已填入，请自行检查。Draft inserted. Review before sending.');
  } catch { status('未找到唯一空白输入框，或页面已变化。Copy manually instead.'); }
};
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('value').value);
    status('已复制 / Copied');
  } catch { $('value').select(); status('请手动复制 / Copy manually'); }
};
$('review').disabled = $('source').disabled = true;
try {
  page = await current(true);
  $('origin').textContent = new URL(page.href).origin;
  $('source').value = page.selection || '';
  reset();
  if (page.selection) review();
} catch { status('无法访问当前页面 / This page is unavailable'); }
