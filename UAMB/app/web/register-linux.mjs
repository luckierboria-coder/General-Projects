import { matches } from './registration-check.mjs';
// Adapted from bundled/browser-companion (MIT).
// Explicit registration only. No Chrome launch, policy change, or extension installation.
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';
const root=path.dirname(fileURLToPath(import.meta.url));
const args=process.argv.slice(2);
const get=key=>{const i=args.indexOf(key);return i<0?undefined:args[i+1];};
const config=get('--config-home')||process.env.XDG_CONFIG_HOME||path.join(process.env.HOME,'.config');
const runtime=get('--node')||process.execPath;
const userData=get('--user-data-dir')||process.env.CHROME_USER_DATA_DIR||path.join(config,args.includes('--edge')?'microsoft-edge':args.includes('--chromium')?'chromium':'google-chrome');
if(![config,runtime,root,userData].every(x=>path.isAbsolute(x)))throw Error('Absolute paths required');
const key=Buffer.from(JSON.parse(fs.readFileSync(path.join(root,'extension','manifest.json'),'utf8')).key,'base64');
const id=createHash('sha256').update(key).digest('hex').slice(0,32).replace(/[0-9a-f]/g,c=>String.fromCharCode(97+parseInt(c,16)));
const folder=path.join(userData,'NativeMessagingHosts');
const wrapperDir=path.join(config,'uamb-web','native-hosts');

const wrapper=path.join(wrapperDir,'uamb-web-host');
const quote=s=>"'"+s.replaceAll("'","'\"'\"'")+"'";
const script='#!/bin/sh\nexec '+quote(runtime)+' '+quote(path.join(root,'native-host.mjs'))+' "$@"\n';
const host={name:'org.uamb.web',description:'UAMB Web',path:wrapper,type:'stdio',allowed_origins:['chrome-extension://'+id+'/']};
const hostFile=path.join(folder,host.name+'.json');
if(!args.includes('--check')){
  fs.mkdirSync(folder,{recursive:true,mode:0o700});fs.mkdirSync(wrapperDir,{recursive:true,mode:0o700});
  fs.writeFileSync(wrapper,script,{mode:0o700});
  fs.chmodSync(wrapper,0o700);
  fs.writeFileSync(hostFile,JSON.stringify(host,null,2)+'\n',{mode:0o600});
}
const registered=matches(hostFile,host,script,true);
console.log(JSON.stringify({registered,hostFile,wrapper,extension:path.join(root,'extension'),extensionId:id}));
