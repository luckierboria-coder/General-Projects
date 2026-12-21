'use strict';
const fs=require('node:fs/promises');
// Only accept the tunnel client's private loopback URL file, never arbitrary URLs.
async function readTunnelHealth(file,{readFile=fs.readFile,fetcher=fetch}={}){
 let raw;
 try{raw=(await readFile(file,'utf8')).trim();}catch{return null;}
 if(raw.length>128||!/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}\/?$/.test(raw))return null;
 let url;try{url=new URL(raw);}catch{return null;}
 try{
  const response=await fetcher(new URL('/health?details=false',url),{signal:AbortSignal.timeout(1200),redirect:'error'});
  const body=await response.json();
  if(typeof body?.live!=='boolean'||typeof body?.ready!=='boolean')return null;
  return body.live&&body.ready;
 }catch{return false;}
}
module.exports={readTunnelHealth};
