'use strict';
const { spawn } = require('node:child_process');
const net = require('node:net');

function localPort() {
  return new Promise((resolve,reject)=>{
    const s=net.createServer();
    s.once('error',reject);
    s.listen(0,'127.0.0.1',()=>{const port=s.address().port;s.close(e=>e?reject(e):resolve(port));});
  });
}
function createCloudflareTunnel({executable,token,onStatus=()=>{},spawnChild=spawn,choosePort=localPort,health=fetch,retryMs=3000}){
  if(typeof token!=='string'||!/^[-_A-Za-z0-9+/=]{20,4096}$/.test(token))throw Error('Invalid Cloudflare tunnel token');
  let active=false,child=null,timer=null,probe=null,status='stopped',generation=0,attempt=0;
  const set=s=>{status=s;onStatus(s);};
  function cancel(){if(timer)clearTimeout(timer);if(probe)clearInterval(probe);timer=probe=null;}
  function retry(g){
    if(!active||g!==generation||timer)return;
    set('reconnecting');
    timer=setTimeout(()=>{timer=null;void launch(g);},Math.min(60000,retryMs*2**Math.min(attempt++,5)));
    timer.unref?.();
  }
  async function launch(g){
    if(!active||g!==generation)return;
    set('connecting');
    let port;
    try{port=await choosePort();}catch{retry(g);return;}
    if(!active||g!==generation)return;
    try{
      // Never put the connector token in argv or log subprocess output.
      const env={...process.env,TUNNEL_TOKEN:token};
      for(const k of ['CONTROL_PLANE_API_KEY','LOCAL_MCP_HTTP_TOKEN','TUNNEL_TOKEN_FILE'])delete env[k];
      const p=spawnChild(executable,['tunnel','--no-autoupdate','--metrics','127.0.0.1:'+port,'run'],{env,windowsHide:true,stdio:['ignore','ignore','ignore']});
      child=p;
      let ended=false;
      const exit=()=>{if(ended)return;ended=true;if(child===p)child=null;if(g!==generation)return;cancel();retry(g);};
      p.once('error',exit);p.once('exit',exit);
      const check=async()=>{
        try{const response=await health('http://127.0.0.1:'+port+'/ready',{signal:AbortSignal.timeout(1000)});
          if(active&&g===generation&&child===p){set(response.ok?'connected':'connecting');if(response.ok)attempt=0;}
        }catch{if(active&&g===generation&&child===p)set('connecting');}
      };
      probe=setInterval(check,3000);probe.unref?.();void check();
    }catch{retry(g);}
  }
  return {
    start(){if(active)return;active=true;attempt=0;void launch(++generation);},
    status:()=>status,
    async stop(){
      active=false;++generation;cancel();const p=child;child=null;
      if(p&&p.pid&&p.exitCode===null&&p.signalCode===null){
        await new Promise(resolve=>{
          let t;const done=()=>{clearTimeout(t);resolve();};
          p.once('exit',done);p.once('error',done);
          t=setTimeout(()=>{try{p.kill('SIGKILL');}catch{}done();},3000);
          try{p.kill();}catch{done();}
        });
      }
      set('stopped');
    }
  };
}
module.exports={createCloudflareTunnel};
