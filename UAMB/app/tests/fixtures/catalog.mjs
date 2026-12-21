import { createInterface } from 'node:readline';

const peer = process.argv[2];
const uri = 'demo://shared/readme';
const text = value => ({ type: 'text', text: peer + ':' + value });
function answer(method, params) {
  switch (method) {
    case 'initialize':
      return { protocolVersion: params.protocolVersion, capabilities: { resources: {}, prompts: {} },
        serverInfo: { name: 'catalog', version: '1' } };
    case 'resources/list':
      return params.cursor ? { resources: [{ uri, name: 'readme' }] }
        : { resources: [{ uri: 'demo://shared/private', name: 'private' }], nextCursor: '2' };
    case 'resources/templates/list':
      return { resourceTemplates: [{ name: 'document', uriTemplate: 'demo://shared/docs/{id}' }] };
    case 'resources/read':
      return { contents: [{ uri: params.uri.endsWith('/mismatch') ? 'demo://private' : params.uri,
        text: peer + ':' + params.uri }] };
    case 'prompts/list':
      return { prompts: [{ name: 'ask', arguments: [{ name: 'topic', required: true }] }, { name: 'private' }] };
    case 'prompts/get':
      return { messages: [
        { role: 'user', content: text(params.arguments.topic) },
        { role: 'user', content: { type: 'resource', resource: { uri, text: peer } } }
      ] };
    default: return {};
  }
}
for await (const line of createInterface({ input: process.stdin })) {
  const { id, method, params } = JSON.parse(line);
  if (id !== undefined) console.log(JSON.stringify({ id, jsonrpc: '2.0', result: answer(method, params) }));
}
