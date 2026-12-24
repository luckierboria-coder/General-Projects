// Package the same application as npm start, including upstream service entry points.
import {cp,mkdir,writeFile,rename,unlink,copyFile,access,mkdtemp,readdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {join,relative,resolve} from 'node:path';
import {tmpdir} from 'node:os';
const win = process.platform==='win32';
if ((!win && process.platform!=='linux') || process.arch!=='x64' || !process.version.startsWith('v24.'))
  throw Error('Use x64 Node 24 on Windows or Linux');
const suffix=win?'.exe':'';
const out='dist/UAMB', resources=out+'/resources', app=resources+'/app';
const run=(file,args,opts={})=>execFileSync(file,args,{stdio:'inherit',...opts});
const source=await mkdtemp(join(tmpdir(),'uamb-tunnel-'));
run('git',['clone','--depth','1','--branch','v0.0.15','https://github.com/openai/tunnel-client.git',source]);
if(execFileSync('git',['rev-parse','HEAD'],{cwd:source,encoding:'utf8'}).trim()!=='a390c168ff1b2d14e73a95991c186c6aba3ff5a0')
  throw Error('Unexpected tunnel-client source revision');
await mkdir('vendor/tunnel-client',{recursive:true});
run('go',['build','-trimpath','-o',resolve('vendor/tunnel-client/tunnel-client'+suffix),'./cmd/client'],{cwd:source});
await copyFile(join(source,'LICENSE'),'vendor/tunnel-client/LICENSE');
await copyFile(join(source,'NOTICE'),'vendor/tunnel-client/NOTICE');
run(process.execPath,['scripts/bundle-cloudflared.js',win?'win':'linux']);
run(process.execPath,['bundled/browser-companion/patch.mjs']);
await mkdir(out);
await cp('node_modules/electron/dist',out,{recursive:true});
await unlink(resources+'/default_app.asar');
await rename(out+(win?'/electron.exe':'/electron'),out+'/UAMB'+suffix);
await mkdir(resources+'/node-runtime');
await copyFile(process.execPath,resources+'/node-runtime/node'+suffix);
for(const [url,target] of [
  ['https://raw.githubusercontent.com/nodejs/node/'+process.version+'/LICENSE','node-runtime/LICENSE'],
  ['https://raw.githubusercontent.com/cloudflare/cloudflared/2026.12.0/LICENSE','cloudflared/LICENSE']
]){
  const response=await fetch(url);
  if(!response.ok)throw Error('Missing license '+target);
  await mkdir(join(resources,target,'..'),{recursive:true});
  await writeFile(join(resources,target),await response.text());
}
for(const name of ['tunnel-client','cloudflared']) await cp('vendor/'+name,resources+'/'+name,{recursive:true});
await mkdir(app);
for(const dir of ['src','web','bundled','assets']) await cp(dir,app+'/'+dir,{recursive:true});
for(const f of await readdir('.')) if(f.endsWith('.mjs')||f==='LICENSE') await copyFile(f,app+'/'+f);
await writeFile(app+'/package.json',JSON.stringify({name:'uamb-local',productName:'UAMB',version:'0.8.2',main:'src/main.js'}));
const packages=execFileSync(process.execPath,[process.env.npm_execpath,'ls','--omit=dev','--all','--parseable'],{encoding:'utf8'});
for(const folder of packages.trim().split(/\r?\n/)){
  const rel=relative(process.cwd(),folder);
  if(!rel)continue;
  if(rel.split(/[\\/]/)[0]!=='node_modules')throw Error('Unexpected package path');
  await cp(folder,join(app,rel),{recursive:true,filter:file=>!relative(folder,file).split(/[\\/]/).includes('node_modules')});
}
for(const file of ['src/main.js','src/renderer/index.html','node_modules/@modelcontextprotocol/sdk/package.json',
  'node_modules/chrome-devtools-mcp/build/src/bin/chrome-devtools-mcp.js']) await access(join(app,file));
for(const [file,target] of [['web/README.md','WEB.md'],['PORTABLE.md','START-HERE.md'],['中文使用说明.md','中文使用说明.md']])
  await copyFile(file,join(out,target));
