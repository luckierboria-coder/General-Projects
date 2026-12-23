// Isolated world, never attach a page message listener or expose the native port.
async function pageStep(op, input) {
  const visible = el => !el.closest('[inert],[aria-hidden=true]') &&
    el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) &&
    el.getBoundingClientRect().width && el.getBoundingClientRect().height;
  const find = selector => [...document.querySelectorAll(selector)].filter(visible);
  const state = globalThis.__uambAuto;
  if (op === 'init') {
    globalThis.__uambAuto = {href:location.href,
      identity:['data-account-id','data-session-id','data-conversation-id'].map(k=>document.querySelector('['+k+']')?.getAttribute(k)),
      replies:new Map()};
    return location.href;
  }
  const valid = () => state && globalThis.__uambAuto === state && location.href === state.href && document.visibilityState === 'visible' &&
    ['data-account-id','data-session-id','data-conversation-id'].every((k,i)=>
      state.identity[i] === document.querySelector('['+k+']')?.getAttribute(k));
  if (!valid()) throw Error('Context changed');
  if (input.selectors) state.selectors = input.selectors;
  const { reply, send, editor } = state.selectors;
  const replies = () => find(reply || '[data-message-author-role="assistant"],[data-role="assistant"],[data-author="assistant"],[data-testid="assistant-message"],model-response,.assistant-message,.message.assistant');
  if (op === 'send') {
    const fields = find(editor || 'textarea,[contenteditable=true],[contenteditable=""],[contenteditable=plaintext-only]')
      .filter(e=>!e.matches(':disabled,[readonly],[aria-disabled=true],[aria-readonly=true]'));
    if (fields.length !== 1) throw Error('Editor ambiguous');
    const el = fields[0];
    const value = () => el instanceof HTMLTextAreaElement ? el.value : el.innerText;
    const buttons = () => find(send || 'button[data-testid="send-button"],button[aria-label*="发送"],button[aria-label^="Send"],button[title="发送"],form button[type="submit"],button.send-button')
      .filter(e=>!e.matches(':disabled,[aria-disabled=true]'));
    if (!(el instanceof HTMLTextAreaElement || el.isContentEditable) ||
        el.querySelector('img,video,iframe,[contenteditable=false]')) throw Error('Editor blocked');
    el.focus();
    if (!valid() || document.activeElement !== el || value().trim() ||
        !document.execCommand('insertText',false,input.text)) throw Error('Draft blocked');
    for (let n=0;n<40;n++) {
      await new Promise(r=>setTimeout(r,100));
      if (!valid() || !el.isConnected || value().trim() !== input.text.trim()) throw Error('Draft changed');
      const targets = buttons();
      if (targets.length !== 1) continue;
      if (targets[0].matches('[aria-label*="Stop"],[aria-label*="停止"],[title*="停止"]')) throw Error('Busy');
      state.replies = new Map(replies().map(e=>[e,e.innerText]));
      state.last = null;
      targets[0].click();
      return true;
    }
    throw Error('No send button');
  }
  const candidates = replies().filter(e=>!e.isContentEditable && !e.closest('form,[role=textbox],[aria-busy=true]') &&
    state.replies.get(e)!==e.innerText && e.innerText.includes(input.turn));
  if (candidates.length>1) throw Error('Ambiguous reply');
  const last = candidates[0];
  if (!last || last !== replies().at(-1) || find('button[data-testid="stop-button"],button[aria-label*="停止生成"],button[aria-label="Stop generating"]').length) {
    state.last = null;
    return null;
  }
  const blocks = [...last.querySelectorAll('pre code,pre:not(:has(code))')].filter(visible);
  if (blocks.length>1) throw Error('Multiple requests');
  const raw = (blocks[0] || last).innerText.trim().replace(/^`{3}(?:json)?\s*([\s\S]*?)\s*`{3}$/i,'$1');
  if (raw.length>20000) throw Error('Oversize');
  if (state.last !== raw) { state.last = raw; return null; }
  try {
    const parsed = JSON.parse(raw);
    return parsed?.uamb === input.turn ? parsed : null;
  } catch { return null; }
}

let running;
async function startAuto() {
  if (running) { running.stop(); return; }
  const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
  if (!tab || running) return;
  const port = chrome.runtime.connectNative('org.uamb.web');
  const tabId = tab.id;
  let documentId, stopped = false;
  const badge = text => chrome.action.setBadgeText({tabId,text}).catch(()=>{});
  async function step(op, input = {}) {
    const [active] = await chrome.tabs.query({active:true,currentWindow:true});
    if (active?.id !== tabId || stopped) throw Error('Inactive tab');
    const [frame] = await chrome.scripting.executeScript({
      target:documentId ? {tabId,documentIds:[documentId]} : {tabId}, func:pageStep,args:[op,input]
    });
    if (!frame || frame.error || frame.result === undefined) throw Error('Page unavailable');
    documentId = frame.documentId;
    return frame.result;
  }
  function stop(success = false) {
    if (stopped) return;
    stopped = true;
    running = undefined;
    port.disconnect();
    if (documentId) chrome.scripting.executeScript({target:{tabId,documentIds:[documentId]},
      func:()=>{ delete globalThis.__uambAuto; }}).catch(()=>{});
    badge(success ? 'OK' : 'STOP');
  }
  running = {tabId,stop};
  port.onDisconnect.addListener(()=>{ void chrome.runtime.lastError; stop(); });
  port.onMessage.addListener(async message=>{
    if (message.end) return stop(message.success);
    try {
      if (!await step('send',message)) throw Error('Not sent');
      for (let n=0; n<240 && !stopped; n++) {
        await new Promise(resolve=>setTimeout(resolve,750));
        const request = await step('read',{turn:message.turn});
        if (request) { port.postMessage(request); return; }
      }
      stop();
    } catch { if (!stopped) port.postMessage({error:true}); }
  });
  try {
    badge('RUN');
    const href = await step('init');
    port.postMessage({action:'automate',href});
  } catch { stop(); }
}
chrome.commands.onCommand.addListener(command=>{ if (command === 'uamb-task') void startAuto(); });
chrome.runtime.onMessage.addListener((message,sender)=>{
  if (sender.url === chrome.runtime.getURL('popup.html') && message === 'uamb-task') void startAuto();
});
chrome.tabs.onRemoved.addListener(id=>{if (running?.tabId === id) running.stop();});
chrome.tabs.onUpdated.addListener((id,change)=>{if (running?.tabId === id && (change.status==='loading' || change.url)) running.stop();});
chrome.tabs.onActivated.addListener(({tabId})=>{if (running && running.tabId!==tabId) running.stop();});
