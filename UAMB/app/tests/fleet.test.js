const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {createMaster,createAgent,endpoint}=require('../src/fleet');
test('fleet: enrollment, private diagnostic allowlist, queued update, revocation and persistence',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'fleet-'));
 const file=path.join(dir,'registry.json');
 let master=await createMaster({file,port:0}),agent;
 try{
  const device=await master.enroll('Shahbaz fixture');
  const origin='http://127.0.0.1:'+master.port;
  const unauthorized=await fetch(origin+'/fleet/v1/poll',{method:'POST',headers:{authorization:'Bearer '+'0'.repeat(64)},body:'{}'});
  assert.equal(unauthorized.status,401);
  assert.throws(()=>endpoint(origin),/HTTPS/);
  assert.throws(()=>endpoint('https://user:pass@example.com'),/origin/);
  assert.equal(master.list()[0].digest,undefined);
  let calls=0,ack;
  agent=createAgent({origin,token:device.token,allowLoopback:true,policy:'download',
    snapshot:async()=>({version:'0.2.17',platform:'win32',services:{local:true},token:'private',events:[{component:'local',kind:'mcp_protocol_failure',at:'2026-12-13T00:00:00Z',secret:'private'}]}),
    handleUpdate:async c=>{calls++;assert.equal(c.version,'0.2.18');return 'ready';},saveAck:async a=>{ack=a;}});
  await agent.poll();
  const record=master.list()[0];
  assert.equal(record.online,true);
  assert.equal(record.snapshot.services.local,true);
  assert.equal(record.snapshot.events[0].kind,'mcp_protocol_failure');
  assert.equal(JSON.stringify(record).includes('private'),false);
  await master.queue(device.id,'0.2.18','download');
  await assert.rejects(master.queue(device.id,'0.2.19','check'),/pending/);
  await agent.poll();assert.equal(calls,1);assert.equal(ack.state,'ready');
  await agent.poll();assert.equal(calls,1);assert.equal(master.list()[0].history[0].state,'ready');
  await master.queue(device.id,'0.2.19','download');
  agent.stop();
  agent=createAgent({origin,token:device.token,allowLoopback:true,policy:'notify',snapshot:async()=>({}),handleUpdate:async()=>{calls++;return 'ready';}});
  await agent.poll();await agent.poll();assert.equal(calls,1);assert.equal(master.list()[0].history.at(-1).state,'policy-denied');
  await master.revoke(device.id);
  await agent.poll();assert.equal(master.list()[0].online,false);
  const disk=await fs.readFile(file,'utf8');assert.equal(disk.includes(device.token),false);
  await master.close();master=await createMaster({file,port:0});
  assert.equal(master.list()[0].revoked,true);
 }finally{agent?.stop();await master.close();await fs.rm(dir,{recursive:true,force:true});}
});

test('direct HTTPS agent: provisioned certificate trust and fleet-wide queue',async t=>{
 const {execFileSync}=require('node:child_process');
 try{execFileSync('openssl',['version'],{stdio:'ignore'});}catch{t.skip('OpenSSL not available for disposable TLS fixture');return;}
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'fleet-tls-'));
 let master,agent,wrong;
 try{
  function generate(stem){
   execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=Fleet fixture','-keyout',path.join(dir,stem+'.key'),'-out',path.join(dir,stem+'.pem')],{stdio:'ignore',windowsHide:true});
  }
  generate('master');generate('wrong');
  const certificate=await fs.readFile(path.join(dir,'master.pem'),'utf8');
  master=await createMaster({file:path.join(dir,'registry.json'),port:0,tls:{cert:certificate,key:await fs.readFile(path.join(dir,'master.key'))}});
  const a=await master.enroll('Connected fixture'),b=await master.enroll('Offline fixture');
  const origin='https://127.0.0.1:'+master.port;
  let status,calls=0;
  const opts={origin,token:a.token,snapshot:async()=>({version:'0.2.17'}),policy:'download',handleUpdate:async()=>{calls++;return 'ready';},onStatus:s=>{status=s;}};
  wrong=createAgent({...opts,certificate:await fs.readFile(path.join(dir,'wrong.pem'),'utf8')});
  await wrong.poll();assert.equal(status,'offline');assert.equal(master.list()[0].lastSeen,null);
  wrong.stop();
  agent=createAgent({...opts,certificate});
  await agent.poll();assert.equal(status,'connected');assert.equal(master.list()[0].online,true);
  assert.deepEqual(await master.queueAll('0.2.18','download'),{queued:2,skipped:0});
  await agent.poll();await agent.poll();
  assert.equal(calls,1);assert.equal(master.list()[0].history[0].state,'ready');
  assert.equal(master.list().find(x=>x.id===b.id).pending.version,'0.2.18');
 }finally{agent?.stop();wrong?.stop();await master?.close();await fs.rm(dir,{recursive:true,force:true});}
});

test('Cloudflare country is coarse, authenticated, and no address retained',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'fleet-country-'));let master;
 try{
  master=await createMaster({file:path.join(dir,'registry.json'),port:0,cloudflare:true});
  const d=await master.enroll('fixture');
  const response=await fetch('http://127.0.0.1:'+master.port+'/fleet/v1/poll',{method:'POST',headers:{authorization:'Bearer '+d.token,'content-type':'application/json','cf-ipcountry':'PK','cf-connecting-ip':'192.0.2.11'},body:JSON.stringify({snapshot:{version:'0.2.17'}})});
  assert.equal(response.status,200);assert.equal(master.list()[0].country,'PK');
  assert.equal((await fs.readFile(path.join(dir,'registry.json'),'utf8')).includes('192.0.2.11'),false);
 }finally{await master?.close();await fs.rm(dir,{recursive:true,force:true});}
});

test('authorized fleet records RC versions and new diagnostic category, not arbitrary data',()=>{
 const {safeSnapshot}=require('../src/fleet');
 const s=safeSnapshot({version:'0.2.19-rc.1',platform:'linux',events:[{component:'local',kind:'remote_rate_limited',httpStatus:429,secret:'do-not-report'}]});
 assert.equal(s.version,'0.2.19-rc.1');
 assert.equal(s.events[0].kind,'remote_rate_limited');
 assert.equal(s.events[0].httpStatus,429);
 assert.equal(JSON.stringify(s).includes('do-not-report'),false);
 assert.equal(safeSnapshot({version:'not-a-version'}).version,'unknown');
});
