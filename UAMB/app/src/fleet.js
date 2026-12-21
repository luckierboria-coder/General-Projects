'use strict';
const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomBytes, randomUUID, createHash, timingSafeEqual, X509Certificate } = require('node:crypto');
const { normalizeEvent } = require('./diagnostics');
const version = x => typeof x === 'string' && /^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(x) ? x : 'unknown';
const reportedVersion = x => typeof x === 'string' && /^\d{1,5}\.\d{1,5}\.\d{1,5}(?:-rc\.[0-9]{1,5})?$/.test(x) ? x : 'unknown';
const hash = s => createHash('sha256').update(s).digest('hex');
const secret = () => randomBytes(32).toString('hex');
const eq = (a,b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a),Buffer.from(b));
const now = () => new Date().toISOString();
const cleanEvents = xs => (Array.isArray(xs) ? xs.slice(-30) : []).map(normalizeEvent).filter(Boolean);
const modes = new Set(['notify','download']);
const states = new Set(['checked','ready','no-update','failed','policy-denied','version-mismatch']);
function safeSnapshot(raw) {
  const x = raw && typeof raw === 'object' ? raw : {};
  return { version: reportedVersion(x.version), platform: ['win32','linux','darwin'].includes(x.platform) ? x.platform : 'unknown',
    services: Object.fromEntries(['local','browser','meta'].map(k=>[k,x.services?.[k]===true])),
    events: cleanEvents(x.events), metaEvents: cleanEvents(x.metaEvents),
    policy: modes.has(x.policy) ? x.policy : 'notify' };
}
async function saveAtomic(file, data) {
  await fs.mkdir(path.dirname(file),{recursive:true,mode:0o700});
  const temp = file+'.'+randomUUID()+'.tmp';
  try { await fs.writeFile(temp,JSON.stringify(data,null,2),{mode:0o600,flag:'wx'}); await fs.rename(temp,file); }
  finally { await fs.rm(temp,{force:true}); }
}
function endpoint(value, allowLoopback=false) {
  const u = new URL(value);
  if (u.username || u.password || u.search || u.hash || u.pathname !== '/') throw new Error('Enter a server origin only.');
  if (u.protocol !== 'https:' && !(allowLoopback && u.protocol==='http:' && u.hostname==='127.0.0.1')) throw new Error('HTTPS is required.');
  return u.origin;
}
// For direct IP deployments, an explicitly provisioned public certificate
// can establish trust without a public CA or any TLS verification bypass.
function certificateTrust(pem) {
  if (typeof pem!=='string'||pem.length>65536||!pem.startsWith('-----BEGIN CERTIFICATE-----')) throw Error('Invalid public certificate.');
  const cert=new X509Certificate(pem);
  if(Date.parse(cert.validFrom)>Date.now()||Date.parse(cert.validTo)<=Date.now())throw Error('Certificate is not currently valid.');
  return {pem,fingerprint:cert.fingerprint256};
}
async function pollRequest(url,token,payload,signal,trust){
  const serialized=JSON.stringify(payload);
  const headers={authorization:'Bearer '+token,'content-type':'application/json'};
  if(!trust){
    const response=await fetch(url,{method:'POST',redirect:'error',headers,body:serialized,signal});
    if(!response.ok)throw Error(response.status===401?'Enrollment rejected':'Server unavailable');
    return response.json();
  }
  return new Promise((resolve,reject)=>{
    const request=https.request(url,{method:'POST',headers,signal,ca:trust.pem,rejectUnauthorized:true,
      checkServerIdentity:(_host,cert)=>eq(cert.fingerprint256,trust.fingerprint)?undefined:new Error('Server certificate does not match the provisioned certificate.')
    },response=>{
      if(response.statusCode!==200){response.resume();reject(Error(response.statusCode===401?'Enrollment rejected':'Server unavailable'));return;}
      const chunks=[];let size=0;
      response.on('data',chunk=>{size+=chunk.length;if(size>65536){response.destroy(Error('Response too large'));return;}chunks.push(chunk);});
      response.once('error',reject);
      response.once('end',()=>{try{resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));}catch(e){reject(e);}});
    });
    request.once('error',reject);request.end(serialized);
  });
}
async function body(req) {
  const chunks=[]; let size=0;
  for await (const c of req) { size+=c.length; if(size>65536) throw new Error('Payload too large'); chunks.push(c); }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
function reply(res,status,data) {
  res.writeHead(status,{'content-type':'application/json','cache-control':'no-store','x-content-type-options':'nosniff'});
  res.end(JSON.stringify(data));
}
async function createMaster({file,port=39182,tls=null,cloudflare=false}) {
  let db={devices:[]};
  try { db=JSON.parse(await fs.readFile(file,'utf8')); if (!Array.isArray(db.devices)) throw Error('Invalid registry'); }
  catch(e){if(e.code!=='ENOENT')throw e;}
  let tail=Promise.resolve();
  const transaction=fn=>{ const p=tail.then(async()=>{const next=structuredClone(db);const result=fn(next);await saveAtomic(file,next);db=next;return result;});tail=p.catch(()=>{});return p; };
  const listener=async(req,res)=>{
    if(req.method!=='POST'||req.url!=='/fleet/v1/poll')return reply(res,404,{error:'Not found'});
    const match=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization||'');
    if(!match)return reply(res,401,{error:'Unauthorized'});
    const digest=hash(match[1]);
    if(!db.devices.some(d=>!d.revoked&&eq(d.digest,digest)))return reply(res,401,{error:'Unauthorized'});
    try {
      const input=await body(req);
      if (!input || typeof input!=='object')return reply(res,400,{error:'Invalid body'});
      const result=await transaction(next=>{
        const d=next.devices.find(d=>!d.revoked&&eq(d.digest,digest));
        if(!d)return null;
        d.lastSeen=now();d.snapshot=safeSnapshot(input.snapshot);
        // Cloudflare geolocation is approximate and used only on the loopback proxy route.
        if(cloudflare){const country=req.headers['cf-ipcountry'];d.country=typeof country==='string'&&/^[A-Z]{2}$/.test(country)&&!['XX','T1'].includes(country)?country:null;}
        if(d.pending && input.ack?.id===d.pending.id && states.has(input.ack.state)){
          d.history.push({id:d.pending.id,version:d.pending.version,state:input.ack.state,at:now()});
          d.history=d.history.slice(-30);d.pending=null;
        }
        if(d.pending && Date.parse(d.pending.expiresAt)<=Date.now()){
          d.history.push({id:d.pending.id,version:d.pending.version,state:'expired',at:now()});
          d.history=d.history.slice(-30);d.pending=null;
        }
        return {command:d.pending};
      });
      return result?reply(res,200,result):reply(res,401,{error:'Unauthorized'});
    } catch {return reply(res,400,{error:'Invalid request'});}
  };
  const server=tls?https.createServer({cert:tls.cert,key:tls.key,minVersion:'TLSv1.2'},listener):http.createServer(listener);
  server.requestTimeout=15000;server.headersTimeout=10000;server.maxConnections=32;
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,tls?'0.0.0.0':'127.0.0.1',resolve);});
  const publicDevice=({digest,...d})=>structuredClone({...d,online:!d.revoked&&Date.now()-Date.parse(d.lastSeen||0)<120000});
  return {
    port:server.address().port, directTls:Boolean(tls),
    list:()=>db.devices.map(publicDevice),
    async enroll(name){
      if(typeof name!=='string'||!name.trim()||name.trim().length>60)throw Error('Device name must be 1–60 characters.');
      const token=secret(),id=randomUUID();
      await transaction(next=>{if(next.devices.length>=100)throw Error('Device limit reached');next.devices.push({id,name:name.trim(),digest:hash(token),createdAt:now(),lastSeen:null,country:null,snapshot:null,revoked:false,pending:null,history:[]});});
      return {id,token};
    },
    async revoke(id){return transaction(next=>{const d=next.devices.find(d=>d.id===id);if(!d)throw Error('Unknown device');d.revoked=true;d.pending=null;return true;});},
    async queue(id,target,action='check'){
      if(version(target)==='unknown'||!['check','download'].includes(action))throw Error('Invalid update command');
      return transaction(next=>{const d=next.devices.find(d=>d.id===id&&!d.revoked);if(!d)throw Error('Unknown device');if(d.pending&&Date.parse(d.pending.expiresAt)>Date.now())throw Error('An update request is already pending');d.pending={id:randomUUID(),action,version:target,expiresAt:new Date(Date.now()+86400000).toISOString()};return d.pending;});
    },
    async queueAll(target,action='check'){
      if(version(target)==='unknown'||!['check','download'].includes(action))throw Error('Invalid update command');
      return transaction(next=>{
        let queued=0, skipped=0;
        for(const d of next.devices){
          if(d.revoked||d.snapshot?.version===target||d.pending&&Date.parse(d.pending.expiresAt)>Date.now()){skipped++;continue;}
          d.pending={id:randomUUID(),action,version:target,expiresAt:new Date(Date.now()+86400000).toISOString()};
          queued++;
        }
        return {queued,skipped};
      });
    },
    close:()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections?.();})
  };
}
function createAgent({origin,token,policy='notify',snapshot,handleUpdate,interval=30000,allowLoopback=false,certificate=null,loadAck=async()=>null,saveAck=async()=>{},onStatus=()=>{}}){
  const url=endpoint(origin,allowLoopback);
  const trust=certificate?certificateTrust(certificate):null;
  if(trust&&!url.startsWith('https://'))throw Error('Pinned certificate requires HTTPS.');
  if(!/^[a-f0-9]{64}$/.test(token)||!modes.has(policy))throw Error('Invalid enrollment configuration');
  let active=true,busy=false,timer=null,ack=null,loaded=false,abort=null;
  async function poll(){
    if(!active||busy)return;
    busy=true;abort=new AbortController();
    try{
      if(!loaded){ack=await loadAck();loaded=true;}
      const data=await pollRequest(url+'/fleet/v1/poll',token,{snapshot:safeSnapshot({...await snapshot(),policy}),ack},AbortSignal.any([abort.signal,AbortSignal.timeout(10000)]),trust);
      if(!active)return;
      onStatus('connected');
      const c=data.command;
      if(c && /^[0-9a-f-]{36}$/.test(c.id) && c.id!==ack?.id && ['check','download'].includes(c.action) && version(c.version)!=='unknown' && Date.parse(c.expiresAt)>Date.now()){
        let state='failed';
        try {state=c.action==='download'&&policy!=='download'?'policy-denied':await handleUpdate(c);} catch {}
        ack={id:c.id,state:states.has(state)?state:'failed'};
        await saveAck(ack);
      }
    }catch{if(active)onStatus('offline');}
    finally{busy=false;abort=null;}
  }
  return {poll,start(){if(timer||!active)return;void poll();timer=setInterval(poll,interval);timer.unref?.();},stop(){active=false;if(timer)clearInterval(timer);timer=null;abort?.abort();}};
}
module.exports={createMaster,createAgent,safeSnapshot,endpoint,saveAtomic,certificateTrust};
