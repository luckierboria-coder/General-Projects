// Synthetic DOM fixtures only. No network navigation, account or extension permissions.
import {puppeteer} from '../node_modules/chrome-devtools-mcp/build/src/third_party/index.js';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const b=await puppeteer.launch({executablePath:process.env.CHROME_PATH || '/usr/bin/chromium',pipe:true,headless:true,args:process.env.GITHUB_ACTIONS==='true'?['--no-sandbox']:[]});
try{
for(const [host,field,send,reply] of [
 ['chatgpt.com','<div contenteditable="true" id="prompt-textarea"></div>','data-testid="send-button"','<article data-message-author-role="assistant"></article>'],
 ['claude.ai','<div class="ProseMirror" contenteditable="true"></div>','aria-label="Send message"','<div class="font-claude-response"></div>'],
 ['gemini.google.com','<rich-textarea><div contenteditable="true"></div></rich-textarea>','class="send-button"','<model-response></model-response>'],
 ['chat.deepseek.com','<textarea id="chat-input"></textarea>','aria-label="Send"','<div data-role="assistant"></div>'],
 ['www.doubao.com','<textarea data-testid="chat_input_input"></textarea>','data-testid="chat_input_send_button"','<div data-testid="assistant-message"></div>'],
 ['chat.qwen.ai','<textarea class="message-input-textarea"></textarea>','aria-label="发送"','<div class="chat-response-message"></div>'],
 ['www.kimi.com','<div contenteditable="true" class="chat-input-editor"></div>','aria-label="发送"','<div class="segment-assistant"></div>'],
 ['grok.com','<textarea></textarea>','aria-label="Send"','<div data-testid="assistant-message"></div>'],
 ['unknown.example','<textarea></textarea>','aria-label="发送"','<article data-role="assistant"></article>']
]){
const p=await b.newPage();
await p.setContent((host==='unknown.example'?'':'<textarea></textarea>')+'<form>'+field+'<button type="button" '+send+'>Send</button></form>'+reply);
await p.addScriptTag({content:readFileSync('web/extension/sites.js','utf8')+'\n'+readFileSync('web/extension/automatic.js','utf8').split('let running;')[0]});
const result=await p.evaluate(async host=>{
 let clicks=0;
 const el=document.querySelector('form textarea, form [contenteditable]');
 document.querySelector('button').onclick=()=>{clicks++;document.querySelector('form').nextElementSibling.innerText=JSON.stringify({uamb:'abc',done:true,answer:'ok'})};
 await pageStep('init',{run:1});
 const msg={run:1,turn:'abc',text:'hello abc',selectors:{},preferred:siteProfile('https://'+host+'/c')};
 const res=await pageStep('send',msg);
 await pageStep('read',{run:1,turn:'abc'});
 const read=await pageStep('read',{run:1,turn:'abc'});
 return [res.stage||res.ok,clicks,el.value||el.innerText,read.value?.answer];
},host);
console.log(host,result);assert.deepEqual(result,[true,1,'hello abc','ok']);
await p.close();
}
const page=await b.newPage();
await page.setContent('<main></main><form><div id="prompt-textarea" class="ProseMirror" contenteditable="true"></div><button type="button" data-testid="send-button">Send</button></form>');
await page.addScriptTag({content:readFileSync('web/extension/sites.js','utf8')+'\n'+readFileSync('web/extension/automatic.js','utf8').split('let running;')[0]});
const evidence=await page.evaluate(async()=>{
 const el=document.querySelector('#prompt-textarea'),main=document.querySelector('main');
 const turn='1234567890abcdef1234567890abcdef';
 const msg={run:1,turn,text:'task '+turn,selectors:{},preferred:siteProfile('https://chatgpt.com/c/fixed')};
 let clicks=0;
 document.querySelector('button').onclick=()=>clicks++;
 el.oninput=()=>el.insertAdjacentHTML('beforeend','<img class="ProseMirror-separator" alt="" contenteditable="false">');
 await pageStep('init',msg);
 const send=await pageStep('send',msg);
 main.innerHTML='<div hidden data-message-author-role="assistant">'+turn+'</div>';
 const hidden=await pageStep('confirm',msg);
 el.replaceChildren();
 main.innerHTML='<div style="display:contents" data-message-author-role="user"><p>task '+turn+'</p></div>';
 const user=await pageStep('confirm',msg);
 main.innerHTML='<article data-turn="assistant"><div style="display:contents" data-message-author-role="assistant"><pre><code></code></pre></div></article>';
 main.querySelector('code').textContent=JSON.stringify({uamb:turn,done:true,answer:'ok'});
 await pageStep('read',msg);
 const read=await pageStep('read',msg);
 main.replaceChildren();
 el.oninput=null;
 await pageStep('init',msg);
 const second=await pageStep('send',msg);
 main.innerHTML='<article data-turn="assistant"><p>'+turn+'</p></article>';
 const assistant=await pageStep('confirm',msg);
 el.innerHTML='<img alt="attachment" src="data:,">';
 await pageStep('init',msg);
 const media=await pageStep('send',msg);
 return {clicks,send,hidden,user,read,second,assistant,media};
});
console.log('Submission evidence',evidence);
assert.equal(evidence.clicks,2);
assert(evidence.send.trace.includes('separator'));
assert.equal(evidence.hidden.value,null);
assert(evidence.user.trace.includes('userPosted'));
assert.equal(evidence.read.value?.answer,'ok');
assert(evidence.assistant.trace.includes('assistantPosted'));
assert.equal(evidence.media.stage,'blocked');
assert(evidence.media.trace.includes('media'));
}finally{await b.close()}
