// Adapted from bundled/browser-companion (MIT).
// Explicit per-user Chrome registration; no browser policy or extension sideload.
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath,pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';import {execFileSync} from 'node:child_process';
export const hostName='org.uamb.web';
export function registrationPlan({root,appData,key,edge=false}){
 const win=path.win32;
 if(!win.isAbsolute(root)||!win.isAbsolute(appData))throw Error('Absolute Windows paths required.');
 const id=createHash('sha256').update(Buffer.from(key,'base64')).digest('hex').slice(0,32).replace(/[0-9a-f]/g,c=>String.fromCharCode(97+parseInt(c,16)));
 const folder=win.join(appData,'uamb-web','native-hosts');
 const manifestPath=win.join(folder,hostName+'.json');
 const manifest={name:hostName,description:'UAMB Web',path:win.join(folder,'uamb-web.cmd'),type:'stdio',allowed_origins:['chrome-extension://'+id+'/']};
 return {folder,manifestPath,manifest,extensionId:id,extension:win.join(root,'extension'),registryKey:win.join('HKCU','Software',...(edge?['Microsoft','Edge']:['Google','Chrome']),'NativeMessagingHosts',hostName)};
}
function main(){
 if(process.platform!=='win32')throw Error('Run this installer helper on Windows.');
 const root=path.dirname(fileURLToPath(import.meta.url)),appData=process.env.APPDATA;
 const key=JSON.parse(fs.readFileSync(path.join(root,'extension','manifest.json'),'utf8')).key;
 const plan=registrationPlan({root,appData,key,edge:process.argv.includes('--edge')});
 const runtime=process.execPath;
 for(const p of [runtime,path.join(root,'native-host.mjs')])if(!fs.existsSync(p))throw Error('Installed file missing: '+p);
 fs.mkdirSync(plan.folder,{recursive:true});
 const script=path.join(root,'native-host.mjs');
 if(/[%"\r\n]/.test(runtime+script))throw Error('Unsupported wrapper path');
 fs.writeFileSync(plan.manifest.path,'@echo off\r\n"'+runtime+'" "'+script+'" %*\r\n');
 const temp=plan.manifestPath+'.tmp';fs.writeFileSync(temp,JSON.stringify(plan.manifest,null,2)+'\n');fs.renameSync(temp,plan.manifestPath);
 execFileSync('reg.exe',['add',plan.registryKey,'/ve','/t','REG_SZ','/d',plan.manifestPath,'/f'],{windowsHide:true,stdio:'pipe'});
 console.log(JSON.stringify({extension:plan.extension,extensionId:plan.extensionId,manifestPath:plan.manifestPath}));
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url)main();
