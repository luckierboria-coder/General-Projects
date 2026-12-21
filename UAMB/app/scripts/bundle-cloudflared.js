'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const platform=process.argv[2];
const assets={linux:['cloudflared-linux-amd64','cloudflared','55a73f40dfac9bee4a3bde83d8e8ff9364ba35816c4921adca949dc4fb9ba3ef'],win:['cloudflared-windows-amd64.exe','cloudflared.exe','d0e5ea55d46d0d28e5b55029f5a960b08751594634eb75e43652aeeb0082bcba']};
(async()=>{
 const asset=assets[platform];if(!asset)throw Error('Use linux or win');
 const [remote,local,expected]=asset;
 const response=await fetch('https://github.com/cloudflare/cloudflared/releases/download/2026.12.0/'+remote,{signal:AbortSignal.timeout(120000)});
 if(!response.ok)throw Error('Cloudflared download failed: '+response.status);
 const data=Buffer.from(await response.arrayBuffer());
 if(crypto.createHash('sha256').update(data).digest('hex')!==expected)throw Error('Cloudflared checksum mismatch');
 const dir=path.resolve(__dirname,'../vendor/cloudflared');await fs.mkdir(dir,{recursive:true});
 await fs.writeFile(path.join(dir,local),data,{mode:0o755});
 if(platform==='linux')await fs.chmod(path.join(dir,local),0o755);
 console.log('Verified Cloudflared 2026.12.0 '+platform);
})().catch(e=>{console.error(e.message);process.exitCode=1;});
