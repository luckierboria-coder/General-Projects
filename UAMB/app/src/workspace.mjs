import { registerExports } from './exports.mjs';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
const root = fs.realpathSync(process.argv[2]);
if (!fs.statSync(root).isDirectory() || root === path.parse(root).root) throw Error('Choose a project subfolder');
const server = new McpServer({name:'uamb-workspace',version:'0.7.0'});
const file = z.string().min(1).max(512);
function resolve(name, create = false) {
  if (name === '.' && !create) return root;
  let current = root;
  const parts = name.split(/[\\/]/);
  for (const [i,part] of parts.entries()) {
    if (!part || part.startsWith('.') || /[:\0]|[. ]$/.test(part) ||
        /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(part)) throw Error();
    current = path.join(current,part);
    const stat = fs.lstatSync(current,{throwIfNoEntry:false});
    if (!stat && create && i===parts.length-1) return current;
    if (!stat || stat.isSymbolicLink() || fs.realpathSync(current)!==current ||
        !(stat.isDirectory() || (stat.isFile() && stat.nlink===1))) throw Error();
  }
  return current;
}
function tool(name,description,inputSchema,fn) {
  server.registerTool(name,{description,inputSchema},async (args,extra)=>{
    try {
      const result = await fn(args,extra);
      const text = typeof result==='string' ? result : JSON.stringify(result);
      if (Buffer.byteLength(text)>15000) throw Error();
      return {content:[{type:'text',text}]};
    } catch { return {isError:true,content:[{type:'text',text:'操作失败，请检查授权目录、类型、大小和路径'}]}; }
  });
}
function read(name) {
  const target = resolve(name);
  if (!fs.statSync(target).isFile() || fs.statSync(target).size>512000) throw Error();
  return fs.readFileSync(target,'utf8');
}
tool('list','列出项目目录，根目录用 .',{path:file},a=>fs.readdirSync(resolve(a.path),{withFileTypes:true})
  .filter(e=>!e.name.startsWith('.')&&!e.isSymbolicLink()).slice(0,200).map(e=>e.name+(e.isDirectory()?'/':'')));
tool('read','读取 UTF-8 文本片段',{path:file,offset:z.number().int().nonnegative().optional()},a=>read(a.path).slice(a.offset||0,(a.offset||0)+3500));
tool('search','按行搜索文本文件',{path:file,text:z.string().min(1)},a=>read(a.path).split(/\r?\n/).flatMap((line,i)=>line.includes(a.text)?[{line:i+1,text:line.slice(0,120)}]:[]).slice(0,30));
tool('mkdir','创建单层目录',{path:file},a=>{fs.mkdirSync(resolve(a.path,true));return 'OK';});
tool('write','原子写入 UTF-8，替换已有文件时保留备份',{path:file,text:z.string().max(12000)},a=>{
  const target=resolve(a.path,true), tmp=path.join(path.dirname(target),'.uamb-'+randomUUID());
  const backup=fs.existsSync(target) ? a.path+'.bak-'+randomUUID() : null;
  if (backup) fs.copyFileSync(target,resolve(backup,true),fs.constants.COPYFILE_EXCL);
  fs.writeFileSync(tmp,a.text,{flag:'wx',mode:0o600});
  try { fs.renameSync(tmp,target); } finally { if(fs.existsSync(tmp)) fs.unlinkSync(tmp); }
  return {saved:true,backup};
});
for(const op of ['move','copy']) tool(op,op==='move'?'移动文件，不覆盖':'复制文件，不覆盖',{from:file,to:file},a=>{
  const src=resolve(a.from),target=resolve(a.to,true);
  if (src===root || !fs.statSync(src).isFile()) throw Error();
  fs.copyFileSync(src,target,fs.constants.COPYFILE_EXCL);
  if(op==='move') fs.unlinkSync(src);
  return 'OK';
});
tool('trash','可恢复删除，返回恢复用的备份文件名',{path:file},a=>{
  const src=resolve(a.path), backup=a.path+'.trash-'+randomUUID();
  if (!fs.statSync(src).isFile()) throw Error();
  fs.renameSync(src,resolve(backup,true));
  return {backup};
});
tool('sqlite_tables','只读列出 SQLite 表名',{path:file},a=>{
  const db=new DatabaseSync(resolve(a.path),{readOnly:true});
  try{return db.prepare("SELECT name FROM sqlite_schema WHERE type='table' LIMIT 100").all();}finally{db.close();}
});
tool('check_js','仅检查 JavaScript 语法',{path:file},a=>new Promise((done,fail)=>{
  const child=spawn(process.execPath,['--check',resolve(a.path)],{env:{},stdio:'ignore',timeout:10000,windowsHide:true});
  child.on('error',fail);child.on('close',code=>done({valid:code===0}));
}));
registerExports(tool,resolve,file);
tool('sqlite_read','只读 SQLite 普通表，最多 30 行',{path:file,table:z.string().regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/),limit:z.number().int().min(1).max(30)},a=>{
  const db=new DatabaseSync(resolve(a.path),{readOnly:true});
  try {
    db.exec('PRAGMA trusted_schema=OFF');
    if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=? AND sql NOT LIKE 'CREATE VIRTUAL%'").get(a.table)) throw Error();
    return db.prepare('SELECT * FROM "' + a.table + '" LIMIT ?').all(a.limit);
  } finally {db.close();}
});
await server.connect(new StdioServerTransport());
