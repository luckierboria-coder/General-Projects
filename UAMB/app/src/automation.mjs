import { Services, normalize } from './services.mjs';
import { arm, taskPlan } from './task.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { homedir } from 'node:os';
import { randomUUID } from 'node:crypto';

export function manager({runtime,base,storage,notify,confirm,choose,stopGateway,original}) {
  const saved = path.join(storage,'services.json'), history = path.join(storage,'history.json');
  fs.mkdirSync(storage,{recursive:true});
  function load(file) {
    try {
      const data = JSON.parse(fs.readFileSync(file,'utf8'));
      return Array.isArray(data) ? data : [];
    } catch { return []; }
  }
  function persist(file,data) {
    const tmp = file + '.' + randomUUID();
    fs.writeFileSync(tmp,JSON.stringify(data),{mode:0o600,flag:'wx'});
    fs.renameSync(tmp,file);
  }
  let configs = load(saved), logs = load(history).slice(-150), task, busy = false, epoch = 0;
  const noteFile = path.join(storage,'notes.json');
  let notes = load(noteFile), answer = '';
  const services = new Services(runtime, notify);
  const state = () => ({configs,logs,notes,answer,peers:services.list(),active:!!task});
  function record(message, id) {
    logs.push({time:new Date().toISOString(),message,id});
    logs = logs.slice(-150);
    try { persist(history,logs); } catch { /* Logging failure must not prevent stopping. */ }
    notify();
  }
  const sources = [path.join(homedir(),'.cursor','mcp.json'),path.join(homedir(),'.claude.json'),
    path.join(homedir(),'.vscode','mcp.json'),path.join(homedir(),'.config','Claude','claude_desktop_config.json')];
  if (process.env.APPDATA) sources.push(path.join(process.env.APPDATA,'Claude','claude_desktop_config.json'));
  async function stop() {
    epoch++;
    task?.stop('紧急停止');
    await Promise.all([services.close(),stopGateway()]);
    record('已停止全部服务与自动任务');
  }
  const dispatch = async (op,data={}) => {
    if (op==='state') return state();
    if (op==='cancel') { epoch++; task?.stop(); return state(); }
    if (op==='panic') { await stop(); return state(); }
    if (busy || task) throw Error('请先停止当前任务或等待操作结束');
    busy = true;
    const before = epoch;
    try {
      const {name} = data;
      if (op==='scan' || op==='import') {
        const paths = op==='scan' ? sources.filter(f=>fs.existsSync(f)) : [await choose(false)].filter(Boolean);
        const found = [];
        let skipped = 0;
        for (const file of paths) {
          try {
            if (fs.statSync(file).size>1024*1024) throw Error();
            const json = JSON.parse(fs.readFileSync(file,'utf8'));
            for (const [key,value] of Object.entries(json.mcpServers || json.servers || {})) {
              try { found.push(normalize(key,value)); } catch { skipped++; }
            }
          } catch { skipped++; }
        }
        return {found,skipped};
      }
      if (['originalLocal','originalChrome','copyLocal','copyChrome'].includes(op)) {
        const spec=await original(op,data.format);
        if (op.startsWith('copy')) return {copied:!!spec};
        if (spec && epoch===before) {
          const {env,...client}=spec;
          await services.start(client,'',env);
          record('已连接原版 MCP · '+spec.name);
        }
        return state();
      }
      if (op==='note') {
        if (!data.text?.trim() || data.text.length>6000) throw Error('笔记限 6000 字符');
        const next = [{id:randomUUID(),text:data.text,time:new Date().toISOString()},...notes].slice(0,100);
        persist(noteFile,next); notes=next;
      } else if (op==='forget') {
        const next = notes.filter(n=>n.id!==data.id);
        persist(noteFile,next); notes=next;
      } else if (op==='clear') {
        persist(history,[]); logs=[]; answer='';
      } else if (op==='save') {
        const item = normalize(name,data);
        if (['workspace','local','chrome'].includes(name)) throw Error('该名称由内置服务保留');
        if (services.peers.has(name)) throw Error('请先停止该服务');
        const next = configs.filter(c=>c.name!==name).concat(item);
        persist(saved,next); configs=next;
      } else if (op==='remove') {
        await services.stop(name);
        const next = configs.filter(c=>c.name!==name);
        persist(saved,next); configs=next;
      } else if (op==='disconnect') {
        await services.stop(name);
        record('停止 '+name);
      } else if (op==='start' || op==='workspace') {
        let spec = configs.find(c=>c.name===name);
        if (op==='workspace') {
          const folder = await choose(true);
          if (!folder) return state();
          spec = {name:'workspace',command:'node',args:[path.join(base,'workspace.mjs'),folder]};
        }
        if (!spec) throw Error('请先保存配置');
        const job=spec.type==='job';
        if (job) {
          const cwd = await choose(true);
          if (!cwd) return state();
          spec = {name,command:'node',args:[path.join(base,'job.mjs'),cwd,spec.command,...spec.args]};
        }
        if (epoch!==before) return state();
        if (await confirm(job?'允许该固定命令作为工具运行？可修改文件或联网，输出将发往网页。':'启动 MCP 服务并读取工具清单？',JSON.stringify(spec,null,2)+
          '\n本地程序以你的用户权限运行。仅启动可信服务，认证信息仅发给所选服务。') && epoch===before) {
          await services.start(spec,job?'':data.token || '');
          record('已连接 '+spec.name);
        }
      } else if (op==='arm') {
        const grants = services.grant(data.tools);
        const plan = taskPlan(data,grants);
        const detail = [plan.href,'最多 '+plan.limit+' 次，15 分钟有效',...[...grants].map(([name,g])=>name+(g.target?' → '+g.target:'')),
          '网页可能诱导工具执行、修改文件或泄露信息。结果将自动发给此网页。仅为可信网页授权必要工具。'].join('\n');
        if (await confirm('授权本次全自动任务？中间操作不再确认',detail) && epoch===before) {
          const id = randomUUID().slice(0,8);
          answer='';
          task = await arm(plan,grants,(text,end,final)=>{
            if (final) answer=final;
            if (end) task = undefined;
            record(text,id);
          });
          if (epoch!==before) task.stop();
        }
      } else throw Error('未知操作');
      return state();
    } finally { busy = false; }
  };
  return {dispatch,stop};
}
