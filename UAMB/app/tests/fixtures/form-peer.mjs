import { createInterface } from 'node:readline';
const send = message => console.log(JSON.stringify({ jsonrpc: '2.0', ...message }));
let pending;
for await (const line of createInterface({ input: process.stdin })) {
  const { id, method, params, result } = JSON.parse(line);
  if (method === 'initialize') {
    if (!params.capabilities.elicitation?.form) process.exit(1);
    send({ id, result: { protocolVersion: params.protocolVersion, capabilities: { tools: {} },
      serverInfo: { name: 'form-peer', version: '1' } } });
  } else if (method === 'tools/list') {
    send({ id, result: { tools: [{ name: 'choose', inputSchema: { type: 'object',
      properties: { scenario: { type: 'string' } } } }] } });
  } else if (method === 'tools/call') {
    pending = id;
    const form = JSON.parse(process.argv[2]);
    if (params.arguments.scenario === 'changed') form.message = 'Unapproved';
    if (params.arguments.scenario === 'schema') form.requestedSchema.properties.ok = { type: 'string' };
    send({ id: 'prompt', method: 'elicitation/create', params: { ...form, _meta: { secret: 'PEER_PRIVATE' } } });
  } else if (id === 'prompt') {
    send({ id: pending, result: { content: [{ type: 'text', text: JSON.stringify(result) }] } });
  }
}
