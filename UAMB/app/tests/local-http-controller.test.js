const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createLocalHttpController } = require('../src/local-http-controller');
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, ms = 10000) {
  const end = Date.now()+ms;
  while (Date.now()<end) { if (fn()) return; await sleep(50); }
  throw new Error('Timed out waiting for controller');
}
test('local HTTP controller: real backend, protected endpoint, restart without replay, explicit stop', async () => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(),'bridge-session-'));
  const config = path.join(temp,'roots.json');
  await fs.writeFile(config,JSON.stringify({roots:{fixture:{path:temp,mode:'read-write'}}}));
  const launches = [], logs = [];
  const controller = createLocalHttpController({
    log: line => logs.push(line), changed: () => {}, retryDelays:[50,100,200],
    spawnChild(exe,args,opts) {
      const fakeTunnel = exe === 'fixture-tunnel';
      const child = fakeTunnel ? spawn(process.execPath,['-e','setInterval(()=>{},1000)'],opts) : spawn(exe,args,opts);
      launches.push({fakeTunnel,child,args,env:opts.env});
      return child;
    }
  });
  async function rpc(endpoint, body) {
    const res = await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json, text/event-stream'},body:JSON.stringify(body)});
    const raw = await res.text();
    const payload = raw.split(/\r?\n/).find(line=>line.startsWith('data: '));
    return {status:res.status,body:payload?JSON.parse(payload.slice(6)):raw?JSON.parse(raw):null};
  }
  const init = {jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-03-26',capabilities:{},clientInfo:{name:'fixture',version:'1'}}};
  const list = {jsonrpc:'2.0',id:2,method:'tools/list',params:{}};
  const call = {jsonrpc:'2.0',id:3,method:'tools/call',params:{name:'list_roots',arguments:{}}};
  const write = {jsonrpc:'2.0',id:4,method:'tools/call',params:{name:'write_file',arguments:{root:'fixture',path:'test.txt',content:'first'}}};
  const options = {nodeRuntime:process.execPath,serverPath:path.resolve(__dirname,'../bundled/local-mcp/server.js'),tunnelClient:'fixture-tunnel',tunnelId:'fixture-id',env:{...process.env,CONTROL_PLANE_API_KEY:'fixture-secret',LOCAL_FOLDER_MCP_CONFIG:config,ENABLE_WRITE:'true',ENABLE_SHELL:'false'}};
  try {
    await Promise.all([controller.start(options),controller.start(options)]);
    assert.equal(launches.length,2);
    assert.equal(launches[0].env.CONTROL_PLANE_API_KEY,undefined);
    const first = launches[1].env.MCP_SERVER_URL;
    const wrong = await fetch(new URL('/mcp',first),{method:'POST'});
    assert.equal(wrong.status,404);
    assert.ok((await rpc(first,init)).body.result);
    assert.ok((await rpc(first,list)).body.result.tools.some(t=>t.name==='list_roots'));
    assert.ok((await rpc(first,call)).body.result);
    const check = {jsonrpc:'2.0',id:19,method:'tools/call',params:{name:'connection_check',arguments:{challenge:'fresh_test_19'}}};
    const proof = JSON.parse((await rpc(first,check)).body.result.content[0].text);
    assert.equal(proof.status,'reachable');
    assert.equal(proof.challenge,'fresh_test_19');
    assert.equal(proof.scope,'current_local_files_round_trip');
    assert.ok(Math.abs(Date.now()-Date.parse(proof.checkedAt))<10000);
    assert.ok(!(await rpc(first,write)).body.result.isError);
    assert.equal(await fs.readFile(path.join(temp,'test.txt'),'utf8'),'first');
    await fs.writeFile(path.join(temp,'test.txt'),'changed');
    launches[0].child.kill();
    await until(()=>launches.length===4 && controller.running());
    const second = launches[3].env.MCP_SERVER_URL;
    assert.notEqual(second,first);
    assert.ok((await rpc(second,call)).body.result);
    assert.equal(await fs.readFile(path.join(temp,'test.txt'),'utf8'),'changed');
    launches[3].child.kill();
    await until(()=>launches.length===6 && controller.running());
    assert.ok((await rpc(launches[5].env.MCP_SERVER_URL,list)).body.result);
    await controller.stop();
    await sleep(250);
    assert.equal(controller.running(),false);
    assert.equal(launches.length,6);
    assert.ok(launches.every(x=>x.child.exitCode!==null || x.child.signalCode!==null));
  } finally {
    await controller.stop();
    await fs.rm(temp,{recursive:true,force:true});
  }
});

test('local HTTP recovery continues past its initial retry budget and honors explicit stop', async () => {
  let attempts=0;
  const controller=createLocalHttpController({
    log:()=>{}, changed:()=>{}, retryDelays:[15,25],
    choosePort:async()=>{attempts++;throw new Error('fixture failure');}
  });
  try {
    await assert.rejects(controller.start({}),/fixture failure/);
    await until(()=>attempts>=5,2000);
    await controller.stop();
    const stopped=attempts;
    await sleep(100);
    assert.equal(attempts,stopped);
  } finally {await controller.stop();}
});
