'use strict';
// Recover desired service processes, never replay browser operations.
function createServiceRecovery({kinds=['local','browser','meta'],running,start,stop,health=async()=>null,log=()=>{},clock=()=>Date.now(),baseDelay=5000,maxDelay=120000,stableMs=60000,unhealthyMs=90000}){
 const states=new Map(kinds.map(k=>[k,{wanted:false,busy:null,failures:0,next:0,healthySince:null,unhealthySince:null}]));
 let closed=false,ticking=false;
 const get=k=>{const s=states.get(k);if(!s)throw Error('Unknown service');return s;};
 function backoff(s){s.failures++;s.next=clock()+Math.min(maxDelay,baseDelay*2**Math.min(s.failures-1,10));s.healthySince=null;s.unhealthySince=null;}
 function enqueue(k,work){
  const s=get(k);const previous=s.busy||Promise.resolve();
  const task=previous.catch(()=>{}).then(work);s.busy=task;
  task.finally(()=>{if(s.busy===task)s.busy=null;}).catch(()=>{});
  return task;
 }
 function requestStart(k){
  if(closed)return Promise.resolve();const s=get(k);s.wanted=true;s.next=0;
  return enqueue(k,async()=>{if(closed||!s.wanted||running(k))return;
   try{await start(k);s.healthySince=null;s.next=clock()+baseDelay;}
   catch(e){backoff(s);throw e;}
  });
 }
 function requestStop(k){
  const s=get(k);s.wanted=false;s.next=0;s.failures=0;s.healthySince=null;s.unhealthySince=null;
  return enqueue(k,()=>stop(k));
 }
 async function tick(){
  if(closed||ticking)return;ticking=true;
  try{
   const jobs=[];
   for(const [k,s] of states){
    if(!s.wanted||s.busy)continue;
    jobs.push((async()=>{
     const alive=running(k);
     let unhealthy=false;
     if(alive){
      let result=null;try{result=await health(k);}catch{}
      if(closed||!s.wanted||s.busy)return;
      if(result===false){
       if(s.unhealthySince===null)s.unhealthySince=clock();
       unhealthy=clock()-s.unhealthySince>=unhealthyMs;
       s.healthySince=null;
      }else{
       s.unhealthySince=null;
       if(s.healthySince===null)s.healthySince=clock();
       if(clock()-s.healthySince>=stableMs){s.failures=0;s.next=0;}
      }
      if(!unhealthy)return;
     }else{s.healthySince=null;s.unhealthySince=null;}
     if(clock()<s.next)return;
     await enqueue(k,async()=>{
      if(closed||!s.wanted||(!unhealthy&&running(k)))return;
      backoff(s);log(k,(unhealthy?'Tunnel health unavailable for sustained interval':'Service process unavailable')+'; reconnecting (attempt '+s.failures+').');
      try{await stop(k);if(!closed&&s.wanted)await start(k);}
      catch(e){log(k,'Recovery attempt failed; retry scheduled.');}
     });
    })());
   }
   await Promise.allSettled(jobs);
  }finally{ticking=false;}
 }
 function close(){closed=true;for(const s of states.values())s.wanted=false;}
 function snapshot(){return Object.fromEntries([...states].map(([k,s])=>[k,{wanted:s.wanted,recovering:!!s.busy,failures:s.failures,next:s.next,unhealthySince:s.unhealthySince}]));}
 return {requestStart,requestStop,tick,close,snapshot};
}
module.exports={createServiceRecovery};
