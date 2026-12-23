// Build one upstream stdio definition for both native clients and the web adapter.
const path = require('node:path');
const fs = require('node:fs/promises');
const {randomUUID} = require('node:crypto');

exports.aiClient = ({base,runtime,storage,settings,confirm,copy}) => async (op,format) => {
  const exporting = op.startsWith('copy');
  const browser = op.endsWith('Chrome');
  const cfg = await settings();
  const name = browser ? 'chrome' : 'local';
  const spec = {name,command:runtime(),args:[],env:{}};
  let description;
  let roots;
  if (browser) {
    spec.args = [path.join(base,'node_modules/chrome-devtools-mcp/build/src/bin/chrome-devtools-mcp.js'),
      '--autoConnect','--no-usage-statistics'];
    if (cfg.browserVision) spec.args.push('--experimentalVision');
    description = 'Chrome DevTools MCP 可读取并操作已登录的 Chrome 标签。请使用单独的测试浏览器。';
  } else {
    roots = Object.create(null);
    for (const item of cfg.roots || []) {
      const key = String(item.name || path.basename(item.path) || 'root').replace(/[^a-zA-Z0-9_-]/g,'_');
      if (Object.hasOwn(roots,key)) throw Error('目录别名重复，请先修改并保存');
      const folder = await fs.realpath(item.path);
      if (!(await fs.stat(folder)).isDirectory()) throw Error('请选择有效目录');
      roots[key] = {path:folder,mode:item.mode==='read-write'?'read-write':'read-only'};
    }
    if (!Object.keys(roots).length) throw Error('请在 Local folders 中添加目录并保存');
    spec.args = [path.join(base,'bundled/local-mcp/server.js')];
    spec.env = {LOCAL_MCP_HTTP_PORT:'0',LOCAL_FOLDER_MCP_CONFIG:path.join(storage,'ai-roots-'+randomUUID()+'.json'),
      ENABLE_WRITE:String(cfg.enableWrite===true), ENABLE_SHELL:String(cfg.enableShell===true),
      FULL_SHELL:String(cfg.enableShell===true && cfg.fullShell===true)};
    description = JSON.stringify(roots,null,2)+'\n允许写入 '+spec.env.ENABLE_WRITE+
      ' · 终端 '+spec.env.ENABLE_SHELL+' · 完整终端 '+spec.env.FULL_SHELL+
      '\n终端以当前用户权限运行，可影响授权目录外的数据。';
  }
  await fs.access(spec.args[0]);
  if (!await confirm(exporting?'复制到可信 AI 客户端？':'为网页任务启动原版 MCP？',
    description+(exporting?'\n客户端将独立运行服务，拥有上述全部权限。关闭 UAMB 不会撤销授权。':'\n仍需单独勾选并授权工具。'))) return;
  if (roots) await fs.writeFile(spec.env.LOCAL_FOLDER_MCP_CONFIG,JSON.stringify({roots}),{flag:'wx',mode:0o600});
  if (exporting) {
    const {command,args,env} = spec;
    copy(require('./client-formats').encode(format,name,{command,args,env}));
  }
  return spec;
};
