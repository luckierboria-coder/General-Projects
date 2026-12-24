// Isolated world, never attach a page message listener or expose the native port.
async function pageStep(op, input) {
  // Chrome may discard exceptions thrown by injected scripts. Return only fixed codes.
  let stage = 'session';
  const trace = [];
  const note = key => { if (!trace.includes(key)) trace.push(key); };
  const result = value => ({ok:true,value,trace});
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
    // A display:contents role wrapper has no box. Require a rendered descendant
    // in that case, and keep composer controls on the strict visibility path.
    const rendered = e => visible(e) || (e.nodeType===1 && getComputedStyle(e).display==='contents' &&
      [...e.querySelectorAll('*')].some(visible));
    const messageText = e => e.innerText || '';
    const eligible = e => !e.isContentEditable && !e.closest('form,[role=textbox],[contenteditable=true]') &&
      !e.querySelector('textarea,[role=textbox],[contenteditable=true]');
    function messagesFor(role,custom,hint,generic,diagnose) {
      const query = selector => [...document.querySelectorAll(selector)];
      let selector=custom || hint || generic;
      if (!custom && preferred.turnRoles) {
        // Keep document order and avoid counting nested author/turn nodes twice.
        const wrapper='[data-turn="'+role+'"]';
        selector=generic+','+wrapper+':not(:has([data-message-author-role],'+generic+','+wrapper+'))';
      }
      let nodes=query(selector);
      if (!custom && hint && selector===hint && !nodes.some(rendered)) nodes=query(generic);
      const shown=nodes.filter(rendered);
      const usable=shown.filter(eligible);
      if (diagnose && !usable.length) note(role+(!nodes.length?'Absent':!shown.length?'Hidden':'Editor'));
      return usable;
    }
    const replies = diagnose => messagesFor('assistant',reply,preferred.reply,'[data-message-author-role="assistant"],[data-role="assistant"],[data-author="assistant"],[data-testid="assistant-message"],model-response,.assistant-message,.message.assistant',diagnose);
    const generating = () => find('button[data-testid="stop-button"],button[aria-label*="停止生成"],button[aria-label="Stop generating"]').length > 0;
    const users = diagnose => messagesFor('user',null,null,'[data-message-author-role="user"],[data-role="user"],[data-author="user"],[data-testid="user-message"]',diagnose);
    function fresh(nodes,before,role) {
      if (!nodes.length) return false;
      const changed=nodes.filter(e=>messageText(e)!==before.get(e));
      if (changed.some(e=>messageText(e).includes(input.turn))) return true;
      if (op==='confirm') note(role+(changed.length?'Mismatch':'Old'));
      return false;
    }
    function delivered() {
      if (fresh(users(op==='confirm'),state.users,'user')) note('userPosted');
      else if (fresh(replies(op==='confirm'),state.replies,'assistant')) note('assistantPosted');
      else return false;
      state.confirmed = true;
      return true;
    }
    if (op === 'send' || op === 'confirm') {
      stage = 'editor';
      const locate = () => controls(editor,preferred.editor,'textarea,[contenteditable=true],[contenteditable=""],[contenteditable=plaintext-only]');
      if (op === 'confirm') {
        if (input.turn !== state.turn) fail('sequence');
        stage = 'reply';
        if (state.confirmed || delivered()) return result('observed');
        stage = 'editor';
        const boxes = locate();
        if (boxes.length===1) {
          const box=boxes[0];
          const text=box instanceof HTMLTextAreaElement ? box.value : box.innerText;
          note(text.trim() ? 'unsent' : 'cleared');
        } else note(boxes.length ? 'ambiguous' : 'missing');
        if (generating()) note('generating');
        return result(null);
      }
      if (state.turn && state.turn === input.turn) fail('sequence');
      state.turn = input.turn;
      state.confirmed = false;
      const fields = locate();
      if (!fields.length) fail('missing');
      if (fields.length !== 1) fail('ambiguous');
      let el = fields[0];
      function blocked() {
        const reject = reason => { note(reason); return true; };
        if (!(el instanceof HTMLTextAreaElement || el.isContentEditable)) return reject('notEditable');
        if (el.matches(':disabled,[aria-disabled=true]')) return reject('editorDisabled');
        if (el.matches('[readonly],[aria-readonly=true]')) return reject('editorReadonly');
        if (el instanceof HTMLTextAreaElement) return false;
        for (const child of el.querySelectorAll('img,video,iframe,[contenteditable=false]')) {
          // ProseMirror adds a source-less separator at a text boundary.
          if (el.classList.contains('ProseMirror') &&
              child.matches('img.ProseMirror-separator:not([src]):not([srcset])[alt=""]')) {
            note('separator');
            continue;
          }
          return reject(child.matches('img,video,iframe')?'media':'lockedChild');
        }
        return false;
      }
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
      const snapshot = nodes => new Map(nodes.map(e=>[e,messageText(e)]));
      state.users = snapshot(users());
      state.replies = snapshot(replies());
      state.last = null;
      if (generating()) fail('busy');
      stage = 'insert';
      const inserted = document.execCommand('insertText',false,input.text);
      note(inserted ? 'inserted' : 'insertFalse');
      // Reacquire the unique editor every tick. Never insert twice, even when
      // the replacement is empty. Once submission is observed, only listen.
      let problem = 'mismatch', matched = false, stable = 0;
      for (let n=0;n<40;n++) {
        await new Promise(r=>setTimeout(r,100));
        check();
        stage = 'reply';
        if (delivered()) return result('observed');
        if (generating()) { note('generating'); return result('uncertain'); }
        stage = 'editor';
        const current = locate();
        if (current.length > 1) { stable = 0; problem = 'ambiguous'; continue; }
        if (current[0] !== el) note('remount');
        el = current[0];
        if (!el?.isConnected || blocked()) { note(el ? 'blocked' : 'missing'); stable = 0; problem = 'detached'; continue; }
        stage = 'mismatch';
        const actual = normalize(value());
        if (actual !== expected) {
          stable = 0;
          if (!actual) {
            note('cleared');
            if (matched) return result('uncertain');
            problem = inserted ? 'empty' : 'insert';
            continue;
          }
          if (!matched && n<5) { problem = 'mismatch'; continue; }
          fail('mismatch');
        }
        note('matched');
        matched = true;
        // Allow the host to publish an outgoing message before clicking.
        if (++stable < 2) { problem = 'detached'; continue; }
        stage = 'button';
        const form = el.closest('form');
        const specific = !send && preferred.send ? find(preferred.send) : [];
        const targets = specific.length ? specific : controls(send,null,'button[data-testid="send-button"],button[aria-label*="发送"],button[aria-label^="Send"],button[title="发送"],form button[type="submit"],button.send-button')
          .filter(b=>send || !form || form.contains(b));
        if (targets.length !== 1) { problem = targets.length ? 'multiple' : 'absent'; note(problem); continue; }
        const button = targets[0];
        if (button.matches('[data-testid="stop-button"],[aria-label*="Stop" i],[aria-label*="停止"],[title*="停止"]')) fail('busy');
        if (button.matches(':disabled,[aria-disabled=true]')) { problem = 'disabled'; note(problem); continue; }
        check();
        stage = 'click';
        note('buttonReady');
        button.click();
        note('clicked');
        // A click is only an attempt. Do not click again if acknowledgement is late.
        return result(delivered() ? 'observed' : 'uncertain');
      }
      if (problem === 'empty' || problem === 'detached') return result('uncertain');
      fail(problem);
    }
    stage = 'reply';
    if (op !== 'read' || input.turn !== state.turn || !state.confirmed) fail('sequence');
    const wait = key => { state.last=null; note(key); return result(null); };
    const messages = replies();
    if (!messages.length) return wait('noAssistant');
    const changed = messages.filter(e=>state.replies.get(e)!==messageText(e));
    if (!changed.length) return wait('noNew');
    note('assistantFound');
    const candidates = changed.filter(e=>messageText(e).includes(input.turn));
    if (!candidates.length) return wait('wrongTurn');
    if (candidates.length>1) fail('ambiguousReply');
    note('turnFound');
    const last = candidates[0];
    const later = messages.slice(messages.indexOf(last)+1);
    if (later.some(e=>e.innerText.trim())) return wait('notLatest');
    if (generating() || last.closest('[aria-busy=true]')) return wait('generating');
    // Ignore copy controls, language headers and nested syntax-highlighting spans.
    const blocks = [...last.querySelectorAll('pre,.cm-content')].filter(visible)
      .filter(e=>!e.parentElement.closest('pre,.cm-content'));
    if (blocks.length>1) fail('blocks');
    const block = blocks[0];
    const node = block?.querySelector('.cm-content') || block?.querySelector('code') || block || last;
    note(block ? 'code' : 'plain');
    const lines = [...node.querySelectorAll('.cm-line')].filter(visible);
    let raw = lines.length ? lines.map(e=>e.innerText).join('\n') : node.innerText;
    if (node===block && !lines.length) {
      const copy=node.cloneNode(true);
      copy.querySelectorAll('button,[role=button],svg,[aria-hidden=true]').forEach(e=>e.remove());
      raw=copy.textContent;
    }
    raw=raw.trim().replace(/^`{3}(?:json)?\s*([\s\S]*?)\s*`{3}$/i,'$1').replace(/^json\s*(?=\{)/i,'');
    if (raw.length>20000) fail('oversize');
    if (state.last !== raw) { state.last = raw; note('settling'); return result(null); }
    let parsed;
    try { parsed=JSON.parse(raw); } catch { note('invalidJson'); return result(null); }
    if (parsed?.uamb !== input.turn) return wait('wrongTurn');
    note('parsed');
    return result(parsed);
  } catch { return {ok:false,stage,trace}; }
}

let running;
async function startAuto() {
  if (running) { running.stop(); return; }
  const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
  if (!tab || running) return;
  const port = chrome.runtime.connectNative('org.uamb.web');
  const tabId = tab.id;
  let preferred, currentTurn;
  const reported = new Set();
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
    if (!stopped && !failed && currentTurn && frame.result.trace?.length) {
      const codes=frame.result.trace.filter(code=>!reported.has(code));
      if (codes.length) {
        codes.forEach(code=>reported.add(code));
        port.postMessage({action:'trace',turn:currentTurn,codes});
      }
    }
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
    currentTurn = message.turn;
    reported.clear();
    try {
      const delivery = await step('send',{...message,preferred});
      if (stopped || failed) return;
      let confirmed = delivery === 'observed';
      for (let n=0; !confirmed && n<240 && !stopped && !failed; n++) {
        await new Promise(resolve=>setTimeout(resolve,750));
        if (stopped || failed) return;
        confirmed = (await step('confirm',{turn:message.turn})) === 'observed';
      }
      if (!confirmed) return report('unconfirmed');
      for (let n=0; n<240 && !stopped && !failed; n++) {
        if (n) await new Promise(resolve=>setTimeout(resolve,750));
        if (stopped || failed) return;
        const request = await step('read',{turn:message.turn});
        if (request && !stopped && !failed) { pending = false; port.postMessage(request); return; }
      }
      report('timeout');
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
