import { createInterface } from 'node:readline';
import fs from 'node:fs';
const tools = ['echo', 'private'].map(name => ({
  name, inputSchema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] }
}));
for await (const line of createInterface({ input: process.stdin })) {
  const { id, method, params } = JSON.parse(line);
  if (id === undefined) continue;
  let result;
  if (method === 'initialize') {
    result = { protocolVersion: params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'fixture', version: '1' } };
  } else if (method === 'tools/list') result = { tools };
  else if (method === 'tools/call') {
    let blocked = false;
    try { fs.readFileSync(process.argv[2]); } catch (error) { blocked = error.code === 'ERR_ACCESS_DENIED'; }
    result = { content: [{ type: 'text', text: JSON.stringify({
      pid: process.pid, text: params.arguments.text, blocked, leaked: !!process.env.UAMB_TOKENS || !!process.env.UAMB_REGISTRY_SHA256
    }) }] };
  } else result = {};
  console.log(JSON.stringify({ id, result, jsonrpc: '2.0' }));
}
