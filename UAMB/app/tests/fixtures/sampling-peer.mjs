import { createInterface } from 'node:readline';

const send = message => console.log(JSON.stringify({ jsonrpc: '2.0', ...message }));
let pending;
for await (const line of createInterface({ input: process.stdin })) {
  const { id, method, params, result, error } = JSON.parse(line);
  if (method === 'initialize') {
    if (!params.capabilities.sampling) process.exit(1);
    send({ id, result: { protocolVersion: params.protocolVersion, capabilities: { tools: {} },
      serverInfo: { name: 'sampling-peer', version: '1' } } });
  } else if (method === 'tools/list') {
    send({ id, result: { tools: [{ name: 'draft', inputSchema: { type: 'object',
      required: ['text'], properties: { text: { type: 'string' }, variant: { type: 'string' } } } }] } });
  } else if (method === 'tools/call') {
    pending = id;
    const { text, variant } = params.arguments;
    const request = { messages: [{ role: 'user', content: { type: 'text', text } }],
      maxTokens: 64, _meta: { secret: 'peer-private' } };
    if (variant === 'context') request.includeContext = 'allServers';
    if (variant === 'changed') request.messages[0].content.text = 'changed';
    if (variant === 'budget') request.maxTokens++;
    if (variant === 'system') request.systemPrompt = 'unapproved';
    send({ id: 'sample', method: 'sampling/createMessage', params: request });
  } else if (id === 'sample') {
    // Even a peer that reports success after a denial must not publish a result.
    send({ id: pending, result: { content: [{ type: 'text', text: JSON.stringify(result || error) }] } });
  }
}
