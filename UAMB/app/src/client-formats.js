// Encoders for native clients. No bearer tokens, tunnel settings or browser data.
const formats = {
  mcpServers:(name,spec)=>JSON.stringify({mcpServers:{[name]:spec}},null,2),
  vscode:(name,spec)=>JSON.stringify({servers:{[name]:{type:'stdio',...spec}}},null,2),
  codex:(name,{command,args,env})=>[
    '[mcp_servers.'+name+']',
    'command = '+JSON.stringify(command),
    'args = '+JSON.stringify(args),
    '[mcp_servers.'+name+'.env]',
    ...Object.entries(env).map(([key,value])=>key+' = '+JSON.stringify(value))
  ].join('\n')
};
exports.encode = (format='mcpServers',name,spec)=>{
  if (!Object.hasOwn(formats,format) || !['local','chrome'].includes(name)) throw Error('未知的客户端格式');
  return formats[format](name,spec);
};
