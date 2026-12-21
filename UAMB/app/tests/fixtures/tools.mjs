import { createInterface } from 'node:readline';

let mode = 'string';
let hidden = false;
let calls = 0;
const tool = (name, type = 'string') => ({
  name,
  inputSchema: { type: 'object', properties: { value: { type } }, required: ['value'], additionalProperties: false }
});
const reply = text => ({ content: [{ type: 'text', text }] });
const notify = () => console.log(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/tools/list_changed' }));

function answer(method, params) {
  if (method === 'initialize') return {
    protocolVersion: params.protocolVersion, capabilities: { tools: { listChanged: true } },
    serverInfo: { name: 'fixture', version: '1' }
  };
  if (method === 'tools/list') {
    if (!params.cursor) return { tools: [tool('control'), tool(hidden ? 'secret2' : 'secret')], nextCursor: '2' };
    return { tools: mode === 'removed' ? [] : [tool('echo', mode)] };
  }
  if (method !== 'tools/call') return {};
  const value = params.arguments.value;
  if (params.name === 'control') {
    if (value === 'count') return reply(String(calls));
    if (value === 'private') hidden = !hidden;
    else mode = value;
    notify();
    notify();
    return reply('ok');
  }
  // Deliberately permissive: only the gateway can reject stale/unauthorized requests.
  calls++;
  return reply(String(value));
}

for await (const line of createInterface({ input: process.stdin })) {
  const { id, method, params } = JSON.parse(line);
  if (id !== undefined) console.log(JSON.stringify({ jsonrpc: '2.0', id, result: answer(method, params) }));
}
