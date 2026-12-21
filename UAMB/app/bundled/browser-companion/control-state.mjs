// Shared local state; no network, arbitrary file access, or shell execution.
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
export function atomic(dir,name,data){
 const tmp=path.join(dir,name+'.'+randomUUID()+'.tmp');
 fs.writeFileSync(tmp,JSON.stringify(data,null,2),{mode:0o600,flag:'wx'});
 try{fs.renameSync(tmp,path.join(dir,name));}catch(e){try{fs.unlinkSync(tmp);}catch{}throw e;}
}
export function load(dir,name){
 try{return JSON.parse(fs.readFileSync(path.join(dir,name),'utf8'))}
 catch(e){if(e.code==='ENOENT')return undefined;throw e;}
}
export function validTarget(id){return typeof id==='string'&&/^[0-9a-f]{32}$/i.test(id);}
export function humanFile(session,id){
 if(!/^[0-9a-f-]{36}$/i.test(session)||!validTarget(id))throw Error('Invalid companion target');
 return 'takeover-'+session+'-'+id+'.json';
}
export function humanPaused(dir,session,id){
 return validTarget(id)&&fs.existsSync(path.join(dir,humanFile(session,id)));
}
export function takeOver(dir,session,id,reason='owner'){
 const current=load(dir,'session.json');
 if(current?.session!==session||!validTarget(id))return false;
 const name=humanFile(session,id);
 if(!fs.existsSync(path.join(dir,name)))atomic(dir,name,{reason,at:Date.now()});
 return true;
}
export function release(dir,session,id){
 if(load(dir,'session.json')?.session!==session)throw Error('Session changed; refresh first.');
 fs.rmSync(path.join(dir,humanFile(session,id)),{force:true});
}
export function currentState(dir){
 const state=load(dir,'session.json');
 if(!state?.session||!Number.isSafeInteger(state.pid))throw Error('Companion not ready');
 try{process.kill(state.pid,0);}catch{throw Error('Companion server is not running');}
 const a=load(dir,'approval.json');
 const grants=a?.session===state.session?a:{};
 const approved=new Set(grants.targets||[]),revoked=new Set(grants.revoked||[]);
 return {...state,paused:fs.existsSync(path.join(dir,'pause')),tabs:state.tabs.map(t=>({
  ...t,approved:approved.has(t.targetId),revoked:revoked.has(t.targetId),
  humanPaused:humanPaused(dir,state.session,t.targetId)
 }))};
}
export function managedTab(state,id){
 const t=state.tabs.find(t=>t.targetId===id);
 if(!t||t.revoked||(!t.agentCreated&&!t.approved))throw Error('Tab is not currently managed');
 return t;
}
