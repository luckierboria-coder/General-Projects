import fs from 'node:fs';
import path from 'node:path';
import {atomic,load,currentState,managedTab,takeOver,release} from './control-state.mjs';
const dir=process.env.AP_COMPANION_CONTROL_DIR;
if(!dir) throw Error('Set AP_COMPANION_CONTROL_DIR to the private directory for this running candidate.');
const state=currentState(dir);
const [action,arg]=process.argv.slice(2);
const file=name=>path.join(dir,name);
if(action==='status')console.log(JSON.stringify(state,null,2));
else if(action==='pause'){fs.writeFileSync(file('pause'),'owner paused\n',{mode:0o600});console.log('Paused at next tool boundary.');}
else if(action==='resume'){fs.rmSync(file('pause'),{force:true});console.log('Resumed globally. No replay; individual takeovers are retained.');}
else if(['approve','revoke','takeover','release'].includes(action)){
 const tab=state.tabs.find(t=>t.pageId===Number(arg));
 if(!tab?.targetId)throw Error('Unknown page ID. Refresh the tab listing first.');
 if(action==='takeover'||action==='release'){
  managedTab(state,tab.targetId);
  if(action==='takeover')takeOver(dir,state.session,tab.targetId,'owner');
  else release(dir,state.session,tab.targetId);
 }else{
  let targets=[],revoked=[];
  const old=load(dir,'approval.json');
  if(old?.session===state.session){targets=old.targets||[];revoked=old.revoked||[];}
  if(action==='approve'){targets=[...new Set([...targets,tab.targetId])];revoked=revoked.filter(t=>t!==tab.targetId);}
  else{targets=targets.filter(t=>t!==tab.targetId);revoked=[...new Set([...revoked,tab.targetId])];}
  if(load(dir,'session.json')?.session!==state.session)throw Error('Session changed; refresh first.');
  atomic(dir,'approval.json',{session:state.session,targets,revoked});
 }
 console.log(action+' recorded for tab '+tab.pageId+' ('+tab.title+')');
}else throw Error('Use status | pause | resume | approve PAGE_ID | revoke PAGE_ID | takeover PAGE_ID | release PAGE_ID');
