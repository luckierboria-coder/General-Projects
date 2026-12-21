const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {execFileSync,spawn}=require('node:child_process');
const files=['manifest.json','background.js','popup.html','popup.css','popup.js'];
const expectedId='aolpiadcnagojeonblpmlfkkhbgkpnbk';
function extensionPath(userData){
 if(!path.isAbsolute(userData))throw Error('Extension setup requires an absolute user folder.');
 return path.join(userData,'chrome-extension');
}
function prepareExtension(source,userData){
 if(!path.isAbsolute(source)||!path.isAbsolute(userData))throw Error('Extension setup requires absolute paths.');
 const content=new Map();
 for(const name of files){
  const p=path.join(source,name);
  let stat;try{stat=fs.lstatSync(p);}catch{throw Error('Bundled extension file missing: '+name+'. Reinstall MCP Bridge.');}
  if(!stat.isFile()||stat.size===0||stat.size>1024*1024)throw Error('Invalid bundled extension file: '+name);
  content.set(name,fs.readFileSync(p));
 }
 let manifest;try{manifest=JSON.parse(content.get('manifest.json').toString('utf8'));}catch{throw Error('Bundled manifest.json is invalid JSON. Reinstall MCP Bridge.');}
 if(manifest.manifest_version!==3||manifest.background?.service_worker!=='background.js'||manifest.action?.default_popup!=='popup.html'||typeof manifest.key!=='string')throw Error('Invalid Browser Companion manifest.');
 const id=createHash('sha256').update(Buffer.from(manifest.key,'base64')).digest('hex').slice(0,32).replace(/[0-9a-f]/g,c=>String.fromCharCode(97+parseInt(c,16)));
 if(id!==expectedId)throw Error('Bundled extension identity does not match the native host.');
 const dest=extensionPath(userData);
 fs.mkdirSync(dest,{recursive:true,mode:0o700});
 if(!fs.lstatSync(dest).isDirectory()||fs.lstatSync(dest).isSymbolicLink())throw Error('Extension destination is not a regular directory.');
 // Only write our known files, never delete unrelated files or modify Chrome preferences.
 for(const [name,data] of content){
  const file=path.join(dest,name);
  if(fs.existsSync(file)&&!fs.lstatSync(file).isFile())throw Error('Unexpected existing extension file: '+name);
  const temp=path.join(dest,'.'+name+'.'+process.pid+'.tmp');
  try{fs.writeFileSync(temp,data,{flag:'wx',mode:0o600});fs.renameSync(temp,file);}finally{try{fs.unlinkSync(temp);}catch{}}
 }
 return {extension:dest,extensionId:id,minimumVersion:manifest.minimum_chrome_version};
}
function chromeExecutable(){
 const env=process.env;
 if(process.platform==='win32'){
  for(const base of [env.LOCALAPPDATA,env.ProgramFiles,env['ProgramFiles(x86)']].filter(Boolean)){
   const p=path.join(base,'Google','Chrome','Application','chrome.exe');if(fs.existsSync(p))return p;
  }
 }else if(process.platform==='linux'){
  for(const name of ['google-chrome','google-chrome-stable']){
   try{const p=execFileSync('which',[name],{encoding:'utf8',timeout:1500}).trim();if(path.isAbsolute(p)&&fs.existsSync(p))return p;}catch{}
  }
 }
 return null;
}
async function openExtensions(){
 const chrome=chromeExecutable();if(!chrome)return {opened:false,warning:'Google Chrome was not found. Open Chrome manually at chrome://extensions.'};
 if(process.platform==='linux'){
  try{
   const version=execFileSync(chrome,['--version'],{encoding:'utf8',timeout:3000}).match(/(\d+)\.\d+/);
   if(version&&Number(version[1])<120)return {opened:false,warning:'Google Chrome 120 or newer is required. Update Chrome before loading the extension.'};
  }catch{}
 }
 return new Promise(resolve=>{
  const child=spawn(chrome,['chrome://extensions'],{detached:true,stdio:'ignore',windowsHide:true});
  child.once('error',()=>resolve({opened:false,warning:'Open chrome://extensions manually.'}));
  child.once('spawn',()=>{child.unref();resolve({opened:true});});
 });
}
module.exports={extensionPath,prepareExtension,openExtensions};
