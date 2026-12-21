// Fair scheduling of explicit page-ID lanes. Global barriers preserve upstream context
// semantics. Only one upstream action executes at a time; no action is ever replayed.
const schedulers=new WeakMap();
export class PageLanes {
 constructor({maxPending=64,maxWait=45000}={}){this.maxPending=maxPending;this.maxWait=maxWait;this.pending=[];this.running=false;this.last=null;}
 acquire(lane=null){
  if(this.pending.length>=this.maxPending)return Promise.reject(Error('Browser Companion queue full; action was not started.'));
  return new Promise((resolve,reject)=>{
   const item={lane,resolve,reject,timer:null};
   item.timer=setTimeout(()=>{
    const i=this.pending.indexOf(item);if(i<0)return;
    this.pending.splice(i,1);reject(Error('Browser Companion queue wait expired; action was not started.'));
   },this.maxWait);item.timer.unref?.();
   this.pending.push(item);this.drain();
  });
 }
 drain(){
  if(this.running||!this.pending.length)return;
  // No reordering across global barriers. Within an explicit page segment,
  // give a different waiting page a turn, while preserving each page's FIFO.
  let index=0;const barrier=this.pending.findIndex(x=>x.lane===null);
  const limit=barrier<0?this.pending.length:barrier;
  if(limit>0&&this.last!==null){const i=this.pending.slice(0,limit).findIndex(x=>x.lane!==this.last);if(i>=0)index=i;}
  const item=this.pending.splice(index,1)[0];clearTimeout(item.timer);this.running=true;this.last=item.lane;
  let released=false;
  item.resolve({[Symbol.dispose]:()=>{if(released)return;released=true;this.running=false;this.drain();}});
 }
}
const barriers=new Set(['new_page','select_page','close_page','list_pages']);
export async function acquirePageLane(mutex,tool,params,enabled){
 if(!enabled)return mutex.acquire();
 let lanes=schedulers.get(mutex);if(!lanes){lanes=new PageLanes();schedulers.set(mutex,lanes);}
 const id=params?.pageId;const lane=!barriers.has(tool)&&Number.isSafeInteger(id)&&id>0?id:null;
 const turn=await lanes.acquire(lane);
 try{
  const guard=await mutex.acquire();
  return {[Symbol.dispose](){try{guard[Symbol.dispose]();}finally{turn[Symbol.dispose]();}}};
 }catch(e){turn[Symbol.dispose]();throw e;}
}
