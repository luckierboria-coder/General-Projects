// Cursor state is scoped to the managed page and current owner-control session.
// No repeated CDP work while the owner is in control.
import fs from 'node:fs';
import {renderCursor} from './ap-cursor.mjs';
const entries=new Map();
let watcher,timer;
const dir=process.env.AP_COMPANION_CONTROL_DIR;
async function paint(e,options={}){
 if(e.page.isClosed())return 0;
 let timeout;
 try{return await Promise.race([e.page.evaluate(renderCursor,{...e.point,mode:e.mode,...options}),new Promise(r=>{timeout=setTimeout(()=>r(0),options.awaitArrival?1200:250);})]);}
 catch{return 0;}finally{clearTimeout(timeout);}

}
function modeOf(e){try{return e.getMode();}catch{return 'removed';}}
async function sync(e){
 const mode=modeOf(e);
 if(mode===e.mode)return;
 e.mode=mode;
 if(mode==='removed')await paint(e,{remove:true});
 else await paint(e,{instant:true});
}
function observe(){
 if(watcher||!dir)return;
 try{
  watcher=fs.watch(dir,(_event,name)=>{
   // Ignore unchanged tab-list broadcasts and temporary files.
   if(name&&!(/^(pause|approval\.json|session\.json|takeover-[a-f0-9-]+\.json)$/i.test(String(name))))return;
   clearTimeout(timer);
   timer=setTimeout(()=>{for(const e of entries.values())void sync(e);},60);
   timer.unref?.();
  });
  watcher.unref?.();
  watcher.on('error',()=>{watcher?.close();watcher=undefined;});
 }catch{}
}
export async function attachCursor(page,getMode){
 const p=page.pptrPage;
 let e=entries.get(p);
 if(e){await sync(e);return;}
 e={page:p,point:{x:48,y:48},mode:null,getMode};
 entries.set(p,e);observe();
 // Normal managed navigation restores the last cursor position. Do not inject
 // into new documents during manual handoff: the human owns that navigation.
 p.on('domcontentloaded',()=>{
  const mode=modeOf(e);e.mode=mode;
  if(mode==='active')void paint(e,{instant:true});
 });
 p.once('close',()=>{entries.delete(p);if(!entries.size){clearTimeout(timer);watcher?.close();watcher=undefined;}});
 await sync(e);
}
export async function moveCursor(page,point){
 const e=entries.get(page.pptrPage);
 if(!e||modeOf(e)!=='active')return 0;
 e.point=point;
 return paint(e,{awaitArrival:true});
}
export async function refreshCursor(page){
 const e=entries.get(page.pptrPage);if(e)await sync(e);
}
