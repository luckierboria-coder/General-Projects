import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {atomic,load,validTarget,humanPaused,takeOver} from './ap-control-state.mjs';
const directory=process.env.AP_COMPANION_CONTROL_DIR;
const session=randomUUID();
const file=name=>path.join(directory,name);
if(directory){
 fs.mkdirSync(directory,{recursive:true,mode:0o700});
 if(process.platform!=='win32'&&(fs.statSync(directory).mode&0o077))throw Error('Owner control directory must be private (0700)');
 atomic(directory,'session.json',{session,pid:process.pid,tabs:[]});
 // Old takeover markers are scoped to obsolete sessions; remove only our own state files.
 for(const name of fs.readdirSync(directory))if(/^takeover-[0-9a-f-]{36}-[0-9a-f]{32}\.json$/i.test(name))try{fs.unlinkSync(file(name));}catch{}
}
export function deny(message){const e=new Error('Browser Companion: '+message);e.code='AP_COMPANION_DENIED';throw e;}
export function targetId(page){return page?.pptrPage?.target()?._targetId;}
export function requireRunning(){
 if(!directory)return;
 if(load(directory,'session.json')?.session!==session)deny('control session changed; restart required.');
 if(fs.existsSync(file('pause')))deny('owner paused browser automation.');
}
export function publishTabs(context,isOwned,monitor){
 if(!directory)return;
 if(load(directory,'session.json')?.session!==session)return;
 atomic(directory,'session.json',{session,pid:process.pid,tabs:context.getPages().filter(p=>!p.pptrPage.isClosed()).map(p=>{
  let title='(new tab)';try{title=new URL(p.pptrPage.url()).hostname||'(local or special page)';}catch{}
  return {pageId:p.id,targetId:targetId(p),agentCreated:isOwned(p),title,monitor:monitor?.(p)||'not-started'};
 })});
}
function grant(page,key){
 if(!directory||!validTarget(targetId(page)))return false;
 const state=load(directory,'approval.json');
 return state?.session===session&&Array.isArray(state[key])&&state[key].includes(targetId(page));
}
export const isApproved=page=>grant(page,'targets');
export const isRevoked=page=>grant(page,'revoked');
export function isHumanPaused(page){return !!directory&&humanPaused(directory,session,targetId(page));}
export function cursorControlMode(page,created){
 if(!directory||load(directory,'session.json')?.session!==session||isRevoked(page)||(!created&&!isApproved(page)))return 'removed';
 if(isHumanPaused(page))return 'human';
 if(fs.existsSync(file('pause')))return 'paused';
 return 'active';
}
export function markHuman(page){if(directory&&!isRevoked(page))takeOver(directory,session,targetId(page),'human-input');}
