import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const source=fs.readFileSync(new URL('../bundled/browser-companion/extension/popup.js',import.meta.url),'utf8');
function node(){return {dataset:{},classList:{toggle(){}},textContent:'',disabled:false,replaceChildren(){},append(){},setAttribute(){}};}
test('owner action arriving during status refresh is queued with exact session and target',async()=>{
 const nodes=new Map(),messages=[],pending=[];
 let notification;
 const tab={tabId:7,pageId:2,targetId:'A'.repeat(32),title:'fixture',humanPaused:false,agentCreated:true,monitor:'ready'};
 const view={connected:true,session:'fixture-session',paused:false,settings:{groupTabs:true,pauseOnOpen:false},active:tab,tabs:[tab]};
 const context=vm.createContext({console,JSON,queueMicrotask,setInterval:()=>0,
  document:{hidden:false,getElementById:id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id)},createElement:node,addEventListener(){}},
  chrome:{runtime:{sendMessage:m=>{messages.push({...m});return new Promise(resolve=>pending.push(resolve))},onMessage:{addListener:f=>notification=f}}}
 });
 vm.runInContext(source,context);
 const flush=()=>new Promise(resolve=>setImmediate(resolve));
 pending.shift()({ok:true,view});await flush();
 notification({kind:'companion-state-changed'});assert.equal(messages.at(-1).action,'view');
 nodes.get('takeover').onclick();assert.equal(messages.length,2);
 pending.shift()({ok:true,view});await flush();
 assert.equal(messages.length,3);assert.deepEqual(messages[2],{action:'takeover',tabId:7,targetId:tab.targetId,session:'fixture-session'});
 pending.shift()({ok:true,view:{...view,active:{...tab,humanPaused:true}}});await flush();
 assert.equal(nodes.get('takeover').textContent,'Return control to AI');
});
