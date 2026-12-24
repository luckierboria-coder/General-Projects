import { test } from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {tmpdir} from 'node:os';
import {mkdtempSync,rmSync,writeFileSync,readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {Services,normalize} from '../src/services.mjs';
import {manager} from '../src/automation.mjs';
import {connect} from 'node:net';
import {taskPlan,arm} from '../src/task.mjs';
import {ticket,address} from '../web/channel.mjs';

function tmp(t) {
  const dir=mkdtempSync(join(tmpdir(),'uamb tests '));
  t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:5}));
  return dir;
}

test('concurrent stdio, bearer HTTP and SSE, validation, stop and denial', {timeout:30000}, async t=>{
  const dir=tmp(t);
  writeFileSync(join(dir,'test.txt'),'hello');
  const token=randomBytes(32).toString('hex');
  const child=spawn(process.execPath,['gateway.mjs',dir,'--http','0'],{env:{...process.env,UAMB_TOKENS:token}});
  const pool=new Services(process.execPath);
  t.after(async()=>{await pool.close();child.kill();});
  const [line]=await once(child.stderr,'data');
  const url=line.toString().trim().split(' ')[1];
  assert.throws(()=>normalize('bad',{url:'http://example.org/mcp'}));
  await Promise.all([
    pool.start({name:'http',type:'http',url:url+'/mcp'},token),
    pool.start({name:'sse',type:'sse',url:url+'/sse'},token),
    pool.start({name:'local',command:'node',args:[resolve('src/workspace.mjs'),dir]})
  ]);
  assert.equal(pool.list().length,3);
  assert.throws(()=>pool.grant(['local/no']));
  const tools=pool.grant(['local/read','local/write','http/local_read_file','sse/local_read_file']);
  for(const name of ['http/local_read_file','sse/local_read_file','local/read'])
    assert.match(await tools.get(name).call({path:'test.txt'}),/hello/);
  await assert.rejects(tools.get('local/read').call({path:'../outside'}));
  await assert.rejects(tools.get('local/read').call({path:1}));
  const backup=JSON.parse(await tools.get('local/write').call({path:'test.txt',text:'changed'}));
  assert.equal(readFileSync(join(dir,backup.backup),'utf8'),'hello');
  await pool.stop('local');
  await assert.rejects(tools.get('local/read').call({path:'test.txt'}));
});

test('restore config without resuming grants, cancellation and emergency stop',async t=>{
  const storage=tmp(t);
  let stopped=false;
  const options={storage,base:resolve('src'),runtime:process.execPath,choose:()=>storage,
    confirm:()=>true,notify:()=>{},stopGateway:()=>{stopped=true;}};
  const m=manager(options);
  await m.dispatch('save',{name:'fixture',command:'node',args:[resolve('tests/fixtures/approved.mjs')]});
  await m.dispatch('start',{name:'fixture',token:'SECRET'});
  assert.equal((await m.dispatch('state')).peers.length,1);
  await m.dispatch('panic');
  assert(stopped);
  const restored=await manager(options).dispatch('state');
  assert.equal(restored.peers.length,0);
  assert.equal(restored.configs.length,1);
  assert(!JSON.stringify(restored).includes('SECRET'));
});

test('reject other URLs, ungranted calls, replay and late results', {timeout:15000}, async t=>{
  const dir=tmp(t);
  const key=process.platform==='win32'?'USERPROFILE':'HOME';
  const old=process.env[key];process.env[key]=dir;
  t.after(()=>{process.env[key]=old;});
  let count=0;
  const grants=new Map([['a/b',{schema:{type:'object'},call:()=>++count}]]);
  const href='https://example.com/chat';
  for(const mode of ['wrong','denied','replay','cancel','failure','unknown','restart']) {
    const plan=taskPlan({href,prompt:'hello',limit:2},grants);
    let reason;
    const task=await arm(plan,grants,(text,end)=>{if(end)reason=text;});
    const socket=connect(address(readFileSync(ticket(),'utf8')));
    const send=async msg=>{
      const data=Buffer.from(JSON.stringify(msg)),head=Buffer.alloc(4);head.writeUInt32LE(data.length);
      socket.write(Buffer.concat([head,data]));
      const [reply]=await once(socket,'data');
      return JSON.parse(reply.subarray(4));
    };
    const init=await send({action:'automate',href:mode==='wrong'?href+'2':href});
    if (mode==='cancel') task.stop();
    else if(mode==='restart'){
      await send({action:'automate',href});
      assert.match(reason,/重复启动/);
    } else if(mode==='failure'||mode==='unknown'){
      await send({error:true,phase:'send',stage:mode==='failure'?'mismatch':'SECRET'});
      if(mode==='failure') assert.match(reason,/第 1 轮 · 发送任务与清单 · 插入后文本不一致/);
      assert(!reason.includes('SECRET'));
    } else if(mode!=='wrong'){
      const req={uamb:init.turn,tool:mode==='denied'?'a/x':'a/b',arguments:{}};
      const res=await send(req);
      if(mode==='replay'){assert.notEqual(res.turn,init.turn); await send(req);}
    }
    assert(reason && reason!=='已完成');
    socket.destroy();
  }
  assert.equal(count,1);
});

test('paginated resources and prompts expose only individually granted entries', async t=>{
  const services=new Services(process.execPath);
  t.after(()=>services.close());
  await services.start({name:'catalog',command:'node',args:[resolve('tests/fixtures/catalog.mjs'),'one']});
  const names=services.list()[0].tools;
  const [read,prompt]=['readme','ask'].map(s=>'catalog/'+names.find(n=>n.endsWith('-'+s)));
  const grant=services.grant([read,prompt]);
  assert.deepEqual(await grant.get(read).call({}),['one:demo://shared/readme']);
  await assert.rejects(grant.get(read).call({uri:'demo://shared/private'}));
  assert.equal((await grant.get(prompt).call({topic:'ok'}))[0].text,'one:ok');
  await assert.rejects(grant.get(prompt).call({}));
});

test('fixed command runs exact user arguments and supports cancellation',async t=>{
  const cwd=tmp(t);
  const services=new Services(process.execPath);
  t.after(()=>services.close());
  const job=resolve('src/job.mjs');
  await services.start({name:'build',command:'node',args:[job,cwd,'node','--version']});
  const tool=services.grant(['build/run']).get('build/run');
  const reply=JSON.parse(await tool.call({}));
  assert.equal(reply.code,0);assert.equal(reply.output.trim(),process.version);
  await services.start({name:'long',command:'node',args:[job,cwd,'node','-e','setTimeout(()=>{},30000)']});
  await assert.rejects(services.grant(['long/run']).get('long/run').call({},AbortSignal.timeout(500)));
});

test('workspace creates five office and CAD formats, refuses overwrite and checks SQLite',async t=>{
  const dir=tmp(t);
  const services=new Services(process.execPath);
  t.after(()=>services.close());
  await services.start({name:'w',command:'node',args:[resolve('src/workspace.mjs'),dir]});
  for(const [ext,args] of Object.entries({docx:{title:'标题',paragraphs:['内容']},
    xlsx:{rows:[['项目',42],['=1+1',3]]},pptx:{slides:[{title:'第一页',body:'内容'}]},
    dxf:{lines:[[0,0,2,3]]},stl:{triangles:[[[0,0,0],[1,0,0],[0,1,0]]]}})){
    const key='w/create_'+ext;
    const grant=services.grant([key]).get(key);
    const input={path:'test.'+ext,...args};
    await grant.call(input);
    const bytes=readFileSync(join(dir,input.path));
    assert.equal(bytes.subarray(0,2).toString(),ext==='stl'?'so':ext==='dxf'?'0\n':'PK');
    await assert.rejects(grant.call(input));
  }
  const {DatabaseSync}=await import('node:sqlite');
  const db=new DatabaseSync(join(dir,'test.db'));
  db.exec('create table sample(i int); insert into sample values(42)');
  db.close();
  const query=services.grant(['w/sqlite_read']).get('w/sqlite_read');
  assert.equal(JSON.parse(await query.call({path:'test.db',table:'sample',limit:1}))[0].i,42);
  await assert.rejects(query.call({path:'test.db',table:'sample;DROP TABLE sample',limit:1}));
});

test('reconnect rotates the grant and keeps an old request from running', {timeout:15000},async t=>{
  const services=new Services(process.execPath);
  t.after(()=>services.close());
  await services.start({name:'demo',command:'node',args:[resolve('tests/fixtures/approved.mjs')]});
  const peer=services.peers.get('demo'),old=peer.generation;
  const grant=services.grant(['demo/echo']).get('demo/echo');
  await peer.client.close();
  for(let i=0;i<60 && peer.generation===old;i++) await new Promise(r=>setTimeout(r,100));
  assert.notEqual(old,peer.generation);
  await assert.rejects(grant.call({text:'stale'}));
  const result=await services.grant(['demo/echo']).get('demo/echo').call({text:'fresh'});
  assert.equal(JSON.parse(result).text,'fresh');
});

test('manually saved notes persist independently of transient results',async t=>{
  const storage=tmp(t);
  const create=()=>manager({runtime:process.execPath,storage,notify:()=>{}});
  const state=await create().dispatch('note',{text:'project milestone'});
  const restored=await create().dispatch('state');
  assert.equal(restored.notes[0].text,'project milestone');
  assert.equal(restored.answer,'');
  await create().dispatch('forget',{id:state.notes[0].id});
  assert.deepEqual((await create().dispatch('state')).notes,[]);
});

import {runInNewContext} from 'node:vm';
const automatic = readFileSync('web/extension/automatic.js','utf8');
test('duplicate deliveries never restart the task or resend a turn', async()=>{
  const noop={addListener(){}}, sent=[], ops=[];
  let receive;
  const port={onMessage:{addListener(fn){receive=fn;}},onDisconnect:noop,postMessage:m=>sent.push(m)};
  const chrome={commands:{onCommand:noop},action:{setBadgeText:async()=>{}},
    runtime:{connectNative:()=>port,onMessage:noop},
    tabs:{query:async()=>[{id:1}],onRemoved:noop,onUpdated:noop,onActivated:noop},
    scripting:{async executeScript({args:[op,input]}) {
      ops.push(op);
      return [{documentId:'doc',result:{ok:true,value:op==='read'?{uamb:input.turn}:op==='confirm'?'observed':true}}];
    }}};
  const start=runInNewContext(automatic+'\nstartAuto',{siteProfile:()=>({}),chrome,crypto,setTimeout:queueMicrotask});
  await start();
  const first={turn:'a',selectors:{}};
  await Promise.all([receive(first),receive(first)]);
  await receive({turn:'b'});
  await receive(first);
  assert.deepEqual(ops,['init','send','confirm','read','send','confirm','read']);
  assert.deepEqual(sent.map(m=>m.action||m.uamb),['automate','a','b']);
});

test('pageStep returns fixed send stages and never clicks after a failed check', async()=>{
  for (const mode of ['hidden','identity','session','missing','ambiguous','draft','insert','mismatch','disabled','absent','multiple','busy','click','ok']) {
    let clicks=0, writes=0;
    class HTMLTextAreaElement {}
    const node={closest:()=>null,checkVisibility:()=>true,getBoundingClientRect:()=>({width:1,height:1}),
      querySelector:()=>null,matches:()=>false,isConnected:true};
    const el=Object.assign(new HTMLTextAreaElement(),node,{value:mode==='draft'?'secret':'',focus(){}});
    const button={...node,matches:s=>s.includes('stop-button')?mode==='busy':mode==='disabled',
      click(){if (mode==='click') throw Error('secret'); clicks++;}};
    const document={visibilityState:'visible',activeElement:el,querySelector:()=>null,
      querySelectorAll:s=>s==='editor'?mode==='missing'?[]:mode==='ambiguous'?[el,el]:[el]:
        s==='send'?mode==='absent'?[]:mode==='multiple'?[button,button]:[button]:[],
      execCommand(){writes++;if(mode==='insert')return false;el.value=mode==='mismatch'?'wrong':'hi';return true;}};
    const step=runInNewContext(automatic.split('let running;')[0]+'\npageStep',
      {document,location:{href:'https://example.org'},HTMLTextAreaElement,setTimeout:queueMicrotask});
    await step('init',{run:1});
    if(mode==='hidden') document.visibilityState='hidden';
    if(mode==='identity') document.querySelector=()=>({getAttribute:()=>1});
    const result=await step('send',{run:mode==='session'?2:1,text:'hi',selectors:{editor:'editor',send:'send'}});
    assert.equal(result.ok?'ok':result.stage,mode);
    assert.equal(clicks,mode==='ok'?1:0);
    assert(writes<=1);
    assert(!JSON.stringify(result).includes('secret'));
  }
});

test('remounted composers: recheck context, refuse modified drafts and never reinsert', async()=>{
  for (const mode of ['changed','empty','absent','disabled','stale','account','hidden','restored','outgoing']) {
    class HTMLTextAreaElement {}
    let clicks=0, writes=0, ticks=0;
    const node={closest:()=>null,checkVisibility:()=>true,getBoundingClientRect:()=>({width:1,height:1}),
      querySelector:()=>null,matches:()=>false,isConnected:true};
    const box=()=>Object.assign(new HTMLTextAreaElement(),node,{value:'',focus(){}});
    let field=box();
    const outgoing={...node,innerText:'task turn123'};
    const button={...node,click(){clicks++;}};
    const document={visibilityState:'visible',activeElement:field,
      querySelector:()=>mode==='account'&&writes?{getAttribute:()=>1}:null,
      querySelectorAll:s=>{
        if (s==='editor') return field?[field]:[];
        if (s==='send') return [button];
        if (s.includes('="user"')&&(mode==='stale'||(mode==='outgoing'&&ticks>=2))) return [outgoing];
        return [];
      },
      execCommand(){
        writes++;
        field.isConnected=false;
        field=box();
        field.value=mode==='changed'?'unrelated':mode==='empty'?'':'task turn123';
        if (mode==='absent') field=null;
        if (mode==='hidden') document.visibilityState='hidden';
        if (mode==='disabled'||mode==='restored') field.matches=()=>mode==='disabled'||ticks<4;
        return true;
      }};
    const step=runInNewContext(automatic.split('let running;')[0]+'\npageStep',
      {document,location:{href:'https://example.org'},HTMLTextAreaElement,setTimeout(fn){ticks++;queueMicrotask(fn);}});
    await step('init',{run:1});
    const res=await step('send',{run:1,turn:'turn123',text:'task turn123',selectors:{editor:'editor',send:'send'}});
    assert.equal(writes,1);
    assert.equal(clicks,['restored','stale'].includes(mode)?1:0,mode);
    assert.equal(res.stage||res.value,({changed:'mismatch',empty:'uncertain',absent:'uncertain',
      disabled:'uncertain',account:'identity',hidden:'hidden',outgoing:'observed',restored:'uncertain',stale:'uncertain'})[mode],mode);
  }
});

import {aiClient} from '../src/ai-client.js';
test('native AI configuration and web grants use upstream Local MCP with the same saved folder policy',async t=>{
  const dir=tmp(t);
  const storage=tmp(t);
  const settings={roots:[{name:'sample',path:dir,mode:'read-write'}],enableWrite:true,enableShell:false,
    apiKey:'NEVER_EXPORT',localTunnelId:'NEVER_EXPORT'};
  let allowed=false, exported;
  const original=aiClient({base:resolve('.'),runtime:()=>process.execPath,storage,
    settings:async()=>settings,confirm:async()=>allowed,copy:value=>{exported=value;}});
  assert.equal(await original('copyLocal'),undefined);
  assert.equal(exported,undefined);
  allowed=true;
  await original('copyLocal');
  assert(!exported.includes('NEVER_EXPORT'));
  const native=JSON.parse(exported).mcpServers.local;
  const s=new Services(process.execPath);
  t.after(()=>s.close());
  await s.start({name:'native',command:native.command,args:native.args},'',native.env);
  assert(!s.list()[0].tools.includes('run_command'));
  const signal=new AbortController().signal;
  const call=(key,args)=>s.grant([key]).get(key).call(args,signal);
  const file={root:'sample',path:'hello.txt'};
  await call('native/write_file',{...file,content:'from native'});
  assert.equal(readFileSync(join(dir,'hello.txt'),'utf8'),'from native');
  settings.enableWrite=false;
  const {env,...spec}=await original('originalLocal');
  await s.start(spec,'',env);
  assert.match(JSON.stringify(await call('local/read_file',file)),/from native/);
  assert.throws(()=>s.grant(['local/write_file']));
  await assert.rejects(call('local/read_file',{...file,path:'../outside'}));
  await original('copyChrome');
  assert(JSON.parse(exported).mcpServers.chrome.args.includes('--autoConnect'));
  assert(!exported.includes('NEVER_EXPORT'));
});

test('native config formats and exact site profiles preserve generic fallback',async()=>{
  const {encode}=await import('../src/client-formats.js');
  const spec={command:'C:\\My Apps\\node.exe',args:['C:\\新目录\\srv.js'],env:{ENABLE_WRITE:'false'}};
  assert.deepEqual(JSON.parse(encode('vscode','local',spec)).servers.local,{type:'stdio',...spec});
  assert.deepEqual(JSON.parse(encode('mcpServers','local',spec)).mcpServers.local,spec);
  assert(encode('codex','local',spec).includes('command = '+JSON.stringify(spec.command)));
  assert.throws(()=>encode('unknown','local',spec));
  const match=runInNewContext(readFileSync('web/extension/sites.js','utf8')+'\nsiteProfile',{URL});
  for(const site of ['chatgpt.com','claude.ai','gemini.google.com','chat.deepseek.com','www.doubao.com','chat.qwen.ai','www.kimi.com','grok.com'])
    assert(match('https://'+site+'/c/1').editor);
  assert.equal(match('https://chatgpt.com.example.org/').editor,undefined);
});

test('ignored click stays unconfirmed until manual submit; no reinsertion or second click',async()=>{
  const node={closest:()=>null,checkVisibility:()=>true,getBoundingClientRect:()=>({width:1,height:1}),
    querySelector:()=>null,querySelectorAll:()=>[],matches:()=>false,isConnected:true};
  class HTMLTextAreaElement {}
  let clicks=0,writes=0;
  const field=Object.assign(new HTMLTextAreaElement(),node,{value:'',focus(){}});
  const button={...node,click(){clicks++;}};
  const assistant=[];
  const document={visibilityState:'visible',activeElement:field,querySelector:()=>null,
    querySelectorAll:s=>s==='editor'?[field]:s==='send'?[button]:s==='assistant'?assistant:[],
    execCommand(){field.value='private task 123';writes++;return true;}};
  const step=runInNewContext(automatic.split('let running;')[0]+'\npageStep',
    {document,location:{href:'https://example.org'},HTMLTextAreaElement,setTimeout:queueMicrotask});
  const msg={run:1,turn:'123'};
  await step('init',msg);
  const send=await step('send',{...msg,text:'private task 123',selectors:{editor:'editor',send:'send',reply:'assistant'}});
  assert.equal(send.value,'uncertain');
  assert(send.trace.includes('clicked'));
  for(let i=0;i<4;i++)assert((await step('confirm',msg)).trace.includes('unsent'));
  assert.equal((await step('read',msg)).stage,'sequence');
  assert.equal((await step('send',msg)).stage,'sequence');
  field.value='';
  assert((await step('confirm',msg)).trace.includes('cleared'));
  assistant.push({...node,innerText:'{"uamb":"123",'});
  assert.equal((await step('confirm',msg)).value,'observed');
  await step('read',msg);
  assert((await step('read',msg)).trace.includes('invalidJson'));
  assistant[0].innerText=JSON.stringify({uamb:'123',tool:'workspace/list',arguments:{path:'.'}});
  await step('read',msg);
  assert.equal((await step('read',msg)).value.tool,'workspace/list');
  assert.equal(clicks,1); assert.equal(writes,1);
});

test('split and coalesced native frames preserve trace ordering and redact page data',async t=>{
  const dir=tmp(t);
  const key=process.platform==='win32'?'USERPROFILE':'HOME';
  const old=process.env[key];process.env[key]=dir;
  t.after(()=>{process.env[key]=old;});
  const grants=new Map([['demo/list',{schema:{type:'object'}}]]);
  const href='https://example.org/';
  const logs=[];
  const task=await arm(taskPlan({href,limit:1,prompt:'test'},grants),grants,m=>logs.push(m));
  t.after(()=>task.stop());
  const socket=connect(address(readFileSync(ticket(),'utf8')));
  t.after(()=>socket.destroy());
  function frame(msg){
    const body=Buffer.from(JSON.stringify(msg)),header=Buffer.alloc(4);
    header.writeUInt32LE(body.length);return Buffer.concat([header,body]);
  }
  socket.write(frame({action:'automate',href}));
  const {turn}=JSON.parse((await once(socket,'data'))[0].subarray(4));
  const frames=Buffer.concat([frame({action:'trace',turn,codes:['unsent','secret']}),
    frame({action:'trace',turn,codes:['parsed']}),frame({uamb:turn,done:true,answer:'secret'})]);
  socket.write(frames.subarray(0,3));
  socket.write(frames.subarray(3));
  await once(socket,'data');
  assert.match(logs.join(' '),/仍有草稿.*解析成功.*本机已收到.*已完成/);
  assert(!logs.join('').includes('secret') && !logs.join('').includes(turn));
});
