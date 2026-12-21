// No host permissions, page scripts, cookie APIs, or debugger attachment.
// getTargets is used exclusively to match CDP target IDs to Chrome tab IDs.
const HOST='com.advertpreneur.browser_companion';
const TITLE='Advertpreneur · AI';
let native=null,state={connected:false,paused:false,tabs:[]},nativeError='';
let mapped=new Map(),badgeIds=new Set(),timer=null,reconcileTask=null,again=false;
let settings={groupTabs:true,pauseOnOpen:false};
let groups={},seen={},session=null;
const pending=new Map();
const ready=(async()=>{
 const local=await chrome.storage.local.get(['groupTabs','pauseOnOpen']);
 settings={...settings,...local};
 const saved=await chrome.storage.session.get(['groups','seen','session']);
 groups=saved.groups||{};seen=saved.seen||{};session=saved.session||null;
})();
function schedule(){
 clearTimeout(timer);timer=setTimeout(()=>reconcile().catch(()=>{}),90);
}
function notifyView(){chrome.runtime.sendMessage({kind:'companion-state-changed'}).catch(()=>{});}
function connect(){
 if(native)return;
 try{
  const port=chrome.runtime.connectNative(HOST);native=port;
  port.onMessage.addListener(msg=>{
   if(msg.kind==='state'){state=msg.state;nativeError='';schedule();notifyView();}
   else if(msg.kind==='reply'){const p=pending.get(msg.id);if(p){pending.delete(msg.id);clearTimeout(p.timer);msg.ok?p.resolve():p.reject(Error(msg.error||'Action failed'));}}
  });
  port.onDisconnect.addListener(()=>{
   if(native!==port)return;nativeError=chrome.runtime.lastError?.message||'Local bridge disconnected';native=null;state={connected:false,paused:false,tabs:[]};
   for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('Local bridge disconnected'));}pending.clear();
   schedule();notifyView();chrome.alarms.create('companion-retry',{delayInMinutes:.5});
  });
 }catch{chrome.alarms.create('companion-retry',{delayInMinutes:.5});}
}
function request(action,targetId){
 if(!native||!state.connected)return Promise.reject(Error('Local bridge not connected'));
 return new Promise((resolve,reject)=>{
  const id=crypto.randomUUID(),timeout=setTimeout(()=>{pending.delete(id);reject(Error('Bridge response timed out'));},4000);
  pending.set(id,{resolve,reject,timer:timeout});
  try{native.postMessage({id,action,session:state.session,targetId});}catch(e){clearTimeout(timeout);pending.delete(id);reject(e);}
 });
}
async function findGroup(windowId){
 const id=groups[windowId];
 if(!Number.isInteger(id))return null;
 try{const g=await chrome.tabGroups.get(id);if(g.windowId===windowId&&g.title===TITLE&&g.color==='purple')return id;}catch{}
 delete groups[windowId];return null;
}
async function reconcile(){
 await ready;if(reconcileTask){again=true;return reconcileTask;}
 reconcileTask=(async()=>{
 try{
  if(state.connected&&session!==state.session){session=state.session;seen={};}
  const all=state.connected?await chrome.debugger.getTargets():[];
  const byTarget=new Map(all.filter(t=>Number.isInteger(t.tabId)).map(t=>[t.id,t.tabId]));
  const next=new Map();
  for(const item of state.tabs||[]){
   const tabId=byTarget.get(item.targetId);if(tabId===undefined)continue;
   try{const tab=await chrome.tabs.get(tabId);next.set(tabId,{...item,tabId,windowId:tab.windowId});}catch{}
  }
  mapped=next;
  for(const id of badgeIds)if(!next.has(id)){try{await chrome.action.setBadgeText({tabId:id,text:''});}catch{}}
  badgeIds=new Set(next.keys());
  for(const [tabId,item] of next){
   const paused=item.humanPaused||state.paused||item.revoked;
   try{
    await chrome.action.setBadgeText({tabId,text:paused?'II':'AI'});
    await chrome.action.setBadgeBackgroundColor({tabId,color:paused?'#a16207':'#6758ee'});
    if(!settings.groupTabs||!item.agentCreated||item.revoked||seen[item.targetId])continue;
    const tab=await chrome.tabs.get(tabId);
    if(tab.pinned||tab.groupId!==-1){seen[item.targetId]=true;continue;}
    // Never reorder the tab the owner is currently looking at.
    if(tab.active)continue;
    let groupId=await findGroup(tab.windowId);
    if(groupId===null){
     groupId=await chrome.tabs.group({tabIds:[tabId],createProperties:{windowId:tab.windowId}});
     await chrome.tabGroups.update(groupId,{title:TITLE,color:'purple',collapsed:false});
     groups[tab.windowId]=groupId;
    }else await chrome.tabs.group({tabIds:[tabId],groupId});
    seen[item.targetId]=true;
   }catch{/* Tab may have closed or moved; never fall back to URL matching. */}
  }
  await chrome.storage.session.set({groups,seen,session});
 }finally{reconcileTask=null;if(again){again=false;schedule();}}
 })();
 return reconcileTask;
}
async function getView(){
 await ready;connect();await reconcile();
 const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
 const item=tab?mapped.get(tab.id):null;
 return {connected:state.connected,session:state.session||null,paused:state.paused,nativeError,settings,active:item||null,tabs:[...mapped.values()].filter(t=>!t.revoked)};
}
chrome.runtime.onMessage.addListener((message,sender,sendResponse)=>{
 if(sender.id!==chrome.runtime.id||!sender.url?.startsWith(chrome.runtime.getURL('')))return false;
 (async()=>{
  await ready;connect();
  if(message.action==='view')return await getView();
  if(message.action==='settings'){
   if(typeof message.groupTabs==='boolean')settings.groupTabs=message.groupTabs;
   if(typeof message.pauseOnOpen==='boolean')settings.pauseOnOpen=message.pauseOnOpen;
   await chrome.storage.local.set(settings);schedule();return await getView();
  }
  if(message.action==='viewTab'){
   await reconcile();
   if(message.session!==state.session)throw Error('Session changed; refresh and try again');
   const t=mapped.get(message.tabId);
   if(!t||t.revoked||message.targetId!==t.targetId)throw Error('Tab changed; refresh and try again');
   await chrome.tabs.update(t.tabId,{active:true});
   // User explicitly requested this view; do not programmatically focus any other window.
   return await getView();
  }
  if(['takeover','release','pause','resume'].includes(message.action)){
   if(message.session!==state.session)throw Error('Session changed; refresh and try again');
   if(['takeover','release'].includes(message.action)){
    await reconcile();
    const t=mapped.get(message.tabId);
    if(!t||t.revoked)throw Error('Tab not managed');
    if(message.targetId!==t.targetId||message.session!==state.session)throw Error('Tab changed; refresh and try again');
    await request(message.action,t.targetId);
   }else await request(message.action);
   return await getView();
  }
  throw Error('Unsupported request');
 })().then(v=>sendResponse({ok:true,view:v}),e=>sendResponse({ok:false,error:String(e.message)}));
 return true;
});
chrome.tabs.onActivated.addListener(info=>{
 (async()=>{
  await ready;connect();await reconcile();
  const t=mapped.get(info.tabId);
  if(settings.pauseOnOpen&&t&&!t.revoked&&!t.humanPaused&&!state.paused)await request('takeover',t.targetId);
  notifyView();
 })().catch(()=>{});
});
chrome.tabs.onCreated.addListener(schedule);
chrome.tabs.onRemoved.addListener(schedule);
chrome.tabs.onUpdated.addListener((_id,change)=>{if(change.status==='complete'||change.groupId!==undefined)schedule();});
chrome.alarms.onAlarm.addListener(a=>{if(a.name==='companion-retry')connect();});
chrome.runtime.onStartup.addListener(connect);
chrome.runtime.onInstalled.addListener(connect);
ready.then(connect);
