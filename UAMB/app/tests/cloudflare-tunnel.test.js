const test=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {createCloudflareTunnel}=require('../src/cloudflare-tunnel');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
test('Cloudflare supervisor uses environment secret, readiness and reconnect; stop cancels retry',async()=>{
 const token='a'.repeat(80), launches=[],statuses=[];
 const controller=createCloudflareTunnel({executable:'fixture',token,retryMs:10,choosePort:async()=>5555,health:async()=>({ok:true}),onStatus:s=>statuses.push(s),
 spawnChild(exe,args,opts){
  assert.equal(exe,'fixture');assert.equal(opts.env.TUNNEL_TOKEN,token);assert.equal(args.includes(token),false);assert.equal(opts.env.CONTROL_PLANE_API_KEY,undefined);
  const p=new EventEmitter();p.pid=1;p.exitCode=null;p.signalCode=null;p.kill=()=>{p.signalCode='SIGTERM';p.emit('exit',null,'SIGTERM');};launches.push(p);return p;
 }});
 try{
  controller.start();await delay(20);assert.equal(controller.status(),'connected');
  launches[0].exitCode=1;launches[0].emit('exit',1);
  await delay(50);assert.equal(launches.length,2);assert.equal(controller.status(),'connected');assert.ok(statuses.includes('reconnecting'));
  await controller.stop();await delay(40);assert.equal(launches.length,2);assert.equal(controller.status(),'stopped');
 }finally{await controller.stop();}
});
