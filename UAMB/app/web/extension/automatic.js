// Isolated world, never attach a page message listener or expose the native port.
async function pageStep(op, input) {
  // Chrome may discard exceptions thrown by injected scripts. Return only fixed codes.
  let stage = 'session';
  const fail = code => { stage = code; throw new Error(); };
  try {
    const visible = el => !el.closest('[inert],[aria-hidden=true]') &&
      el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) &&
      el.getBoundingClientRect().width && el.getBoundingClientRect().height;
    const find = selector => [...document.querySelectorAll(selector)].filter(visible);
    const keys = ['data-account-id','data-session-id','data-conversation-id'];
    const marker = k => document.querySelector('['+k+']')?.getAttribute(k);
    if (op === 'init') {
      globalThis.__uambAuto = {href:location.href,run:input.run,identity:keys.map(marker),replies:new Map()};
      return {ok:true,value:location.href};
    }
    const state = globalThis.__uambAuto;
    function check() {
      if (document.visibilityState !== 'visible') fail('hidden');
      if (!state || state.run !== input.run || globalThis.__uambAuto !== state) fail('session');
      if (location.href !== state.href) fail('url');
      if (!keys.every((k,i)=>state.identity[i] === marker(k))) fail('identity');
    }
    check();
    if (input.selectors) {
      state.selectors = input.selectors;
      state.preferred = input.preferred;
    }
    const { reply, send, editor } = state.selectors;
    const preferred = state.preferred || {};
    function controls(custom,hint,generic) {
      if (custom) return find(custom);
      const scoped = hint ? find(hint) : [];
      return scoped.length ? scoped : find(generic);
    }
    const replies = () => controls(reply,preferred.reply,'[data-message-author-role="assistant"],[data-role="assistant"],[data-author="assistant"],[data-testid="assistant-message"],model-response,.assistant-message,.message.assistant');
    const generating = () => find('button[data-testid="stop-button"],button[aria-label*="停止生成"],button[aria-label="Stop generating"]').length > 0;
    if (op === 'send') {
      stage = 'editor';
      const locate = () => controls(editor,preferred.editor,'textarea,[contenteditable=true],[contenteditable=""],[contenteditable=plaintext-only]');
      const fields = locate();
      if (!fields.length) fail('missing');
      if (fields.length !== 1) fail('ambiguous');
      let el = fields[0];
      const blocked = () => !(el instanceof HTMLTextAreaElement || el.isContentEditable) ||
        el.matches(':disabled,[readonly],[aria-disabled=true],[aria-readonly=true]') ||
        el.querySelector('img,video,iframe,[contenteditable=false]');
      if (blocked()) fail('blocked');
      // ProseMirror renders one paragraph per line. innerText adds extra blank lines.
      const value = () => {
        if (el instanceof HTMLTextAreaElement) return el.value;
        if (el.childNodes.length && [...el.childNodes].every(n=>n.nodeName==='P'))
          return [...el.children].map(p=>p.innerText.replace(/\n$/,'')).join('\n');
        return el.innerText;
      };
      const normalize = text => text.replace(/\r\n?/g,'\n').replace(/\u00a0/g,' ').trim();
      const expected = normalize(input.text);
      stage = 'focus';
      el.focus();
      check();
      if (document.activeElement !== el) fail('focus');
      if (value().trim()) fail('draft');
      // A site may submit synchronously from the input handler. Snapshot BEFORE
      // inserting so even a complete first reply can still be read on the next poll.
      stage = 'reply';
      const users = () => find('[data-message-author-role="user"],[data-role="user"],[data-author="user"],[data-testid="user-message"]');
      const snapshot = nodes => new Map(nodes.map(e=>[e,e.innerText]));
      const previousUsers = snapshot(users());
      state.replies = snapshot(replies());
      state.last = null;
      const fresh = (nodes, before) => nodes.some(e=>!e.isContentEditable &&
        !e.closest('form,[role=textbox],[contenteditable]') &&
        e.innerText !== before.get(e) && e.innerText.includes(input.turn));
      if (generating()) fail('busy');
      stage = 'insert';
      const inserted = document.execCommand('insertText',false,input.text);
      // Reacquire the unique editor every tick. Never insert twice, even when
      // the replacement is empty. Once submission is observed, only listen.
      let problem = 'mismatch', matched = false, stable = 0;
      for (let n=0;n<40;n++) {
        await new Promise(r=>setTimeout(r,100));
        check();
        stage = 'reply';
        if (fresh(users(),previousUsers) || fresh(replies(),state.replies))
          return {ok:true,value:'observed'};
        if (generating()) return {ok:true,value:'uncertain'};
        stage = 'editor';
        const current = locate();
        if (current.length > 1) { stable = 0; problem = 'ambiguous'; continue; }
        if (current[0] !== el) stable = 0;
        el = current[0];
        if (!el?.isConnected || blocked()) { stable = 0; problem = 'detached'; continue; }
        stage = 'mismatch';
        const actual = normalize(value());
        if (actual !== expected) {
          stable = 0;
          if (!actual) {
            if (matched) return {ok:true,value:'uncertain'};
            problem = inserted ? 'empty' : 'insert';
            continue;
          }
          if (!matched && n<5) { problem = 'mismatch'; continue; }
          fail('mismatch');
        }
        matched = true;
        // Allow the host to publish an outgoing message before clicking.
        if (++stable < 2) { problem = 'detached'; continue; }
        stage = 'button';
        const form = el.closest('form');
        const targets = controls(send,preferred.send,'button[data-testid="send-button"],button[aria-label*="发送"],button[aria-label^="Send"],button[title="发送"],form button[type="submit"],button.send-button')
          .filter(b=>send || !form || form.contains(b));
        if (targets.length !== 1) { problem = targets.length ? 'multiple' : 'absent'; continue; }
        const button = targets[0];
        if (button.matches('[data-testid="stop-button"],[aria-label*="Stop" i],[aria-label*="停止"],[title*="停止"]')) fail('busy');
        if (button.matches(':disabled,[aria-disabled=true]')) { problem = 'disabled'; continue; }
        check();
        stage = 'click';
        button.click();
        return {ok:true,value:true};
      }
      if (problem === 'empty' || problem === 'detached') return {ok:true,value:'uncertain'};
      fail(problem);
    }
    stage = 'reply';
    function read() {
      const candidates = replies().filter(e=>!e.isContentEditable && !e.closest('form,[role=textbox],[aria-busy=true]') &&
        state.replies.get(e)!==e.innerText && e.innerText.includes(input.turn));
      if (candidates.length>1) fail('ambiguousReply');
      const last = candidates[0];
      if (!last || last !== replies().at(-1) || generating()) {
        state.last = null;
        return null;
      }
      const blocks = [...last.querySelectorAll('pre code,pre:not(:has(code))')].filter(visible);
      if (blocks.length>1) fail('blocks');
      const raw = (blocks[0] || last).innerText.trim().replace(/^`{3}(?:json)?\s*([\s\S]*?)\s*`{3}$/i,'$1');
      if (raw.length>20000) fail('oversize');
      if (state.last !== raw) { state.last = raw; return null; }
      try {
        const parsed = JSON.parse(raw);
        return parsed?.uamb === input.turn ? parsed : null;
      } catch { return null; }
    }
    return {ok:true,value:read()};
  } catch { return {ok:false,stage}; }
}

let running;
async function startAuto() {
  if (running) { running.stop(); return; }
  const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
  if (!tab || running) return;
  const port = chrome.runtime.connectNative('org.uamb.web');
  const tabId = tab.id;
  let preferred;
  const run = crypto.randomUUID(), seen = new Set();
  let documentId, stopped = false, pending = false, failed = false, phase = 'init';
  function report(stage) {
    if (stopped || failed) return;
    if (phase === 'init') return stop();
    failed = true;
    clearPage();
    const code = /^[a-zA-Z]{1,20}$/.test(stage) ? stage : 'unknown';
    try { port.postMessage({error:true,phase,stage:code}); } catch { stop(); }
  }
  const badge = text => chrome.action.setBadgeText({tabId,text}).catch(()=>{});
  async function step(op, input = {}) {
    phase = op;
    const [active] = await chrome.tabs.query({active:true,currentWindow:true});
    if (active?.id !== tabId || stopped || failed) throw Error('inactive');
    const [frame] = await chrome.scripting.executeScript({
      target:documentId ? {tabId,documentIds:[documentId]} : {tabId}, func:pageStep,args:[op,{...input,run}]
    }).catch(()=>{ throw Error('inject'); });
    if (!frame || frame.error || !frame.result) throw Error('frame');
    if (!frame.result.ok) throw Error(frame.result.stage);
    documentId = frame.documentId;
    return frame.result.value;
  }
  function clearPage() {
    if (documentId) chrome.scripting.executeScript({target:{tabId,documentIds:[documentId]},
      func:id=>{ if (globalThis.__uambAuto?.run===id) delete globalThis.__uambAuto; },args:[run]}).catch(()=>{});
  }
  function stop(success = false) {
    if (stopped) return;
    stopped = true;
    running = undefined;
    port.disconnect();
    clearPage();
    badge(success ? 'OK' : 'STOP');
  }
  running = {tabId,stop,report};
  port.onDisconnect.addListener(()=>{ void chrome.runtime.lastError; stop(); });
  port.onMessage.addListener(async message=>{
    if (message.end) return stop(message.success);
    if (failed || stopped || seen.has(message.turn)) return;
    if (pending || typeof message.turn !== 'string' || seen.size && message.selectors) return report('sequence');
    seen.add(message.turn);
    pending = true;
    try {
      const delivery = await step('send',{...message,preferred});
      if (stopped || failed) return;
      phase = 'read';
      for (let n=0; n<240 && !stopped && !failed; n++) {
        await new Promise(resolve=>setTimeout(resolve,750));
        if (stopped || failed) return;
        const request = await step('read',{turn:message.turn});
        if (request && !stopped && !failed) { pending = false; port.postMessage(request); return; }
      }
      report(delivery === 'uncertain' ? 'unconfirmed' : 'timeout');
    } catch (error) { report(error.message); }
  });
  try {
    badge('RUN');
    const href = await step('init');
    preferred = siteProfile(href);
    port.postMessage({action:'automate',href});
  } catch { stop(); }
}
chrome.commands.onCommand.addListener(command=>{ if (command === 'uamb-task') void startAuto(); });
chrome.runtime.onMessage.addListener((message,sender)=>{
  if (sender.url === chrome.runtime.getURL('popup.html') && message === 'uamb-task') void startAuto();
});
chrome.tabs.onRemoved.addListener(id=>{if (running?.tabId === id) running.report('inactive');});
chrome.tabs.onUpdated.addListener((id,change)=>{if (running?.tabId === id && (change.status==='loading' || change.url)) running.report('url');});
chrome.tabs.onActivated.addListener(({tabId})=>{if (running && running.tabId!==tabId) running.report('inactive');});
