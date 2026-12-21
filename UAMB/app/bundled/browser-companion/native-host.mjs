// Chrome Native Messaging host. Only the paired extension can use these narrow commands.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {currentState,managedTab,takeOver,release} from './control-state.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));
const manifest=JSON.parse(fs.readFileSync(path.join(root,'extension','manifest.json'),'utf8'));
const extensionId=createHash('sha256').update(Buffer.from(manifest.key,'base64')).digest('hex').slice(0,32).replace(/[0-9a-f]/g,c=>String.fromCharCode(97+parseInt(c,16)));
if(process.argv[2]!==('chrome-extension://'+extensionId+'/'))process.exit(2);
const dir=process.env.AP_COMPANION_CONTROL_DIR;
if(!dir||!path.isAbsolute(dir))process.exit(2);
const max=64*1024;
function send(value){
 const payload=Buffer.from(JSON.stringify(value));
 if(payload.length>max)return;
 const head=Buffer.alloc(4);head.writeUInt32LE(payload.length);
 process.stdout.write(Buffer.concat([head,payload]));
}
function state(){
 try{
  const s=currentState(dir);
  return {connected:true,session:s.session,paused:s.paused,tabs:s.tabs.filter(t=>t.agentCreated||t.approved).map(({pageId,targetId,agentCreated,title,monitor,approved,revoked,humanPaused})=>({pageId,targetId,agentCreated,title,monitor,approved,revoked,humanPaused}))};
 }catch{return {connected:false,paused:false,tabs:[]};}
}
let last='';
function publish(force=false){
 const s=state(), serialized=JSON.stringify(s);
 if(force||last!==serialized){last=serialized;send({kind:'state',state:s});}
}
function handle(msg){
 const id=msg?.id;
 try{
  if(typeof id!=='string'||id.length>100)throw Error('Invalid request');
  if(msg.action==='status'){publish(true);send({kind:'reply',id,ok:true});return;}
  if(!['takeover','release','pause','resume'].includes(msg.action))throw Error('Action not allowed');
  const s=currentState(dir);
  if(msg.session!==s.session)throw Error('Session changed; refresh first');
  if(msg.action==='pause')fs.writeFileSync(path.join(dir,'pause'),'owner paused\n',{mode:0o600});
  else if(msg.action==='resume')fs.rmSync(path.join(dir,'pause'),{force:true});
  else{
   managedTab(s,msg.targetId);
   if(msg.action==='takeover')takeOver(dir,s.session,msg.targetId,'browser-owner');
   else release(dir,s.session,msg.targetId);
  }
  publish(true);send({kind:'reply',id,ok:true});
 }catch(e){send({kind:'reply',id:typeof id==='string'?id.slice(0,100):'',ok:false,error:String(e.message).slice(0,180)});}
}
let buffer=Buffer.alloc(0);
process.stdin.on('data',chunk=>{
 buffer=Buffer.concat([buffer,chunk]);
 while(buffer.length>=4){
  const size=buffer.readUInt32LE(0);
  if(size===0||size>max){process.exit(3);return;}
  if(buffer.length<size+4)break;
  const frame=buffer.subarray(4,size+4);buffer=buffer.subarray(size+4);
  try{handle(JSON.parse(frame.toString('utf8')));}catch{send({kind:'error',error:'Malformed JSON'});}
 }
 if(buffer.length>max+4)process.exit(3);
});
let debounce,watcher;
function observe(){
 if(watcher)return;
 try{watcher=fs.watch(dir,()=>{clearTimeout(debounce);debounce=setTimeout(()=>publish(),80);});watcher.on('error',()=>{watcher.close();watcher=undefined;});}catch{}
}
const timer=setInterval(()=>{observe();publish();},1500);
observe();publish(true);
function stop(){clearInterval(timer);clearTimeout(debounce);watcher?.close();}
process.stdin.on('end',stop);process.stdin.on('close',stop);
process.stdout.on('error',()=>{stop();process.exit(0);});
