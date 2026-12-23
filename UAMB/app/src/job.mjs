// The desktop user supplies the executable, working directory and entire argument vector.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { spawn } from 'node:child_process';
import { resolve,parse,isAbsolute } from 'node:path';
const [cwd,program,...args] = process.argv.slice(2);
if (!cwd || !isAbsolute(cwd) || resolve(cwd)===parse(cwd).root || !program) throw Error('Invalid task');
const server=new McpServer({name:'uamb-fixed-command',version:'0.7.0'});
let running;
function terminate() {
  if (!running || running.exitCode!==null) return;
  if (process.platform==='win32' && running.pid) {
    const killer=spawn(resolve(process.env.SystemRoot,'System32/taskkill.exe'),['/pid',String(running.pid),'/T','/F'],
      {windowsHide:true,stdio:'ignore'});
    killer.on('error',()=>running?.kill());
  } else {
    try { process.kill(-running.pid,'SIGKILL'); } catch { running.kill(); }
  }
}
process.stdin.once('end',terminate);
process.once('SIGTERM',terminate);
server.registerTool('run',{description:'执行用户预先锁定的命令，无参数。返回退出码和输出末尾。',inputSchema:{}},
  async (_args,extra)=>{
    if (running || extra.signal.aborted) throw Error('Unavailable');
    return new Promise((done,fail)=>{
      const child=spawn(program==='node'?process.execPath:program,args,{
        cwd,shell:false,windowsHide:true,detached:process.platform!=='win32',stdio:['ignore','pipe','pipe']
      });
      running=child;
      let output='';
      const append=data=>{output=(output+data).slice(-3500);};
      for (const stream of [child.stdout,child.stderr]) stream.setEncoding('utf8').on('data',append);
      extra.signal.addEventListener('abort',terminate,{once:true});
      const timer=setTimeout(terminate,75000);
      child.on('error',fail);
      child.once('close',(code,signal)=>{
        clearTimeout(timer);extra.signal.removeEventListener('abort',terminate);
        running=undefined;
        done({content:[{type:'text',text:JSON.stringify({code,signal,output})}]});
      });
    });
  });
await server.connect(new StdioServerTransport());
