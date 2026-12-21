const $=id=>document.getElementById(id);
let view=null,busy=false,pendingRefresh=false,pendingAction=null;
async function call(action,extra={}){
 if(busy){
  if(action==='view')pendingRefresh=true;
  else if(!pendingAction){pendingAction={action,extra};}
  else $('notice').textContent='Another command is pending. Please retry after it completes.';
  return;
 }
 busy=true;
 if(action!=='view')$('notice').textContent='';
 try{
  const result=await chrome.runtime.sendMessage({action,...extra});
  if(!result?.ok)throw Error(result?.error||'Companion not responding');
  view=result.view;render();
 }catch(e){$('notice').textContent=e.message;}
 finally{
  busy=false;
  if(pendingAction){const next=pendingAction;pendingAction=null;queueMicrotask(()=>call(next.action,next.extra));}
  else if(pendingRefresh){pendingRefresh=false;queueMicrotask(()=>call('view'));}
 }
}
function render(){
 const s=view,active=s.active,managed=!!active&&!active.revoked;
 $('connection').textContent=s.connected?(s.paused?'Automation paused':'Bridge connected'):'Bridge offline';
 $('dot').classList.toggle('online',s.connected&&!s.paused);
 $('count').textContent=s.tabs.length+' managed';
 $('activeLabel').textContent=managed?(active.humanPaused?'You have control':'Agent-managed tab'):'Your own tab';
 $('activeDetail').textContent=managed?(active.humanPaused?'Complete verification or other manual work yourself. Return control to AI only after the page is ready.':(active.monitor==='ready'?'Watch the cursor, or take over before completing human verification.':'Use the takeover button before interacting.')):(s.connected?'Automation cannot take over this tab without local approval.':(s.nativeError||'Start Web MCP in Browser Companion mode.'));
 $('takeover').textContent=active?.humanPaused?'Return control to AI':'Take over this tab';
 $('takeover').disabled=!s.connected||!managed;
 $('global').textContent=s.paused?'Resume all':'Pause all';$('global').disabled=!s.connected;
 $('groupTabs').checked=s.settings.groupTabs;$('pauseOnOpen').checked=s.settings.pauseOnOpen;
 const holder=$('tabs');
 const listKey=JSON.stringify([s.session,s.paused,s.tabs.map(t=>[t.tabId,t.targetId,t.pageId,t.title,t.humanPaused,t.agentCreated,t.approved])]);
 if(holder.dataset.listKey===listKey)return;
 holder.dataset.listKey=listKey;holder.replaceChildren();
 if(!s.tabs.length){const p=document.createElement('p');p.className='empty';p.textContent='No managed tabs yet.';holder.append(p);}
 for(const t of s.tabs){
  const row=document.createElement('div');row.className='tab-row';
  const details=document.createElement('div'),name=document.createElement('strong'),status=document.createElement('small');
  name.textContent=t.title;status.textContent=t.humanPaused?'Owner control':s.paused?'Paused':t.agentCreated?'AI managed':'Approved';
  details.append(name,status);
  const button=document.createElement('button');button.textContent='View';button.setAttribute('aria-label','View managed tab '+t.pageId+' '+t.title);
  button.onclick=()=>call('viewTab',{tabId:t.tabId,targetId:t.targetId,session:s.session});row.append(details,button);holder.append(row);
 }
}
$('takeover').onclick=()=>{if(view?.active)call(view.active.humanPaused?'release':'takeover',{tabId:view.active.tabId,targetId:view.active.targetId,session:view.session});};
$('global').onclick=()=>call(view?.paused?'resume':'pause',{session:view?.session});
$('groupTabs').onchange=()=>call('settings',{groupTabs:$('groupTabs').checked});
$('pauseOnOpen').onchange=()=>call('settings',{pauseOnOpen:$('pauseOnOpen').checked});
chrome.runtime.onMessage.addListener(m=>{if(m.kind==='companion-state-changed')call('view');});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)call('view');});
call('view');setInterval(()=>{if(!busy&&!document.hidden)call('view');},1000);
