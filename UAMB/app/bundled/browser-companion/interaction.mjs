// Operational takeover guard, not a security boundary. Never captures key values or text.
import {randomUUID} from 'node:crypto';
const watches=new WeakMap();
const graceMs=140;
function installListener(binding, marker) {
  if(globalThis[marker])return;
  Object.defineProperty(globalThis,marker,{value:true,configurable:true});
  const notify=e=>{
    if(!e.isTrusted)return;
    // Only report the occurrence of a gesture, never its contents or coordinates.
    try{Promise.resolve(globalThis[binding]()).catch(()=>{});}catch{}
  };
  for(const type of ['pointerdown','keydown','wheel','touchstart'])
    addEventListener(type,notify,{capture:true,passive:true});
}
function wrapInput(obj, names, state){
  if(!obj)return;
  for(const name of names){
    const original=obj[name];
    if(typeof original!=='function')continue;
    Object.defineProperty(obj,name,{configurable:true,writable:true,value:async function(...args){
      state.depth++;
      try{return await Reflect.apply(original,this,args);}
      finally{state.depth--;state.last=Date.now();}
    }});
  }
}
export function monitorStatus(page){return watches.get(page?.pptrPage)?.status||'not-started';}
export async function watchPage(page,onHuman){
  const p=page?.pptrPage;
  if(!p||p.isClosed())return;
  if(watches.has(p))return watches.get(p).ready;
  const state={status:'starting',depth:0,last:0};
  watches.set(p,state);
  state.ready=(async()=>{
    try{
      const suffix=randomUUID().replaceAll('-','');
      const binding='__ap_owner_signal_'+suffix, marker='__ap_owner_listener_'+suffix;
      await p.exposeFunction(binding,()=>{
        if(state.depth===0&&Date.now()-state.last>graceMs)onHuman(page);
      });
      await p.evaluateOnNewDocument(installListener,binding,marker);
      await Promise.allSettled(p.frames().map(f=>f.evaluate(installListener,binding,marker)));
      wrapInput(p.mouse,['click','move','down','up','wheel','drag','dragEnter','dragOver','drop','dragAndDrop','reset'],state);
      wrapInput(p.keyboard,['press','down','up','type','sendCharacter','insertText'],state);
      wrapInput(p.touchscreen,['tap','touchStart','touchMove','touchEnd'],state);
      state.status='ready';
    }catch{state.status='manual-only';}
  })();
  return state.ready;
}
