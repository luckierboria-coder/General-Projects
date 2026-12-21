import fs from 'node:fs';
import { createInterface } from 'node:readline';

const send = message => console.log(JSON.stringify({ jsonrpc: '2.0', ...message }));
const tools = [{ name: 'inspect', inputSchema: { type: 'object', properties: { wait: { type: 'boolean' } } } }];
let pending;
for await (const line of createInterface({ input: process.stdin })) {
  const { id, method, params, result } = JSON.parse(line);
  if (method === 'initialize') {
    if (!params.capabilities.roots) process.exit(1);
    send({ id, result: { protocolVersion: params.protocolVersion, capabilities: { tools: {} },
      serverInfo: { name: 'roots-fixture', version: '1' } } });
  } else if (method === 'tools/list') send({ id, result: { tools } });
  else if (method === 'tools/call') {
    pending = { id, params };
    send({ id: 'ask', method: 'roots/list' });
  } else if (id === 'ask') {
    const roots = result.roots;
    const own = fs.readFileSync(new URL('demo.txt', roots[0].uri + '/'), 'utf8');
    let blocked = false;
    try { fs.readFileSync(process.argv[2]); } catch (e) { blocked = e.code === 'ERR_ACCESS_DENIED'; }
    const text = JSON.stringify({ own, blocked, roots, pid: process.pid });
    const reply = () => send({ id: pending.id, result: { content: [{ type: 'text', text }] } });
    if (pending.params.arguments.wait) {
      send({ method: 'notifications/progress', params: { progressToken: pending.params._meta.progressToken, progress: 1 } });
      setTimeout(reply, 1500);
    } else reply();
  }
}
