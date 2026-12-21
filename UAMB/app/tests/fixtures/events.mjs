import { createInterface } from 'node:readline';
const watch = 'test://peer/watch';
let hidden = false;
const subscriptions = new Set();
const notify = (name, params = {}) => console.log(JSON.stringify({
  jsonrpc: '2.0', method: 'notifications/' + name, params
}));
function answer(method, params) {
  switch (method) {
    case 'initialize':
      return { protocolVersion: params.protocolVersion, serverInfo: { name: 'events', version: '1' },
        capabilities: { resources: { subscribe: true, listChanged: true }, prompts: { listChanged: true } } };
    case 'resources/list':
      return { resources: [
        { name: 'static', uri: 'test://peer/static' },
        ...(hidden ? [] : [{ name: 'watch', uri: watch }])
      ] };
    case 'prompts/list':
      return { prompts: [{ name: 'static' }, { name: hidden ? 'other' : 'ask' }] };
    case 'resources/templates/list':
      return { resourceTemplates: [{ name: 'control', uriTemplate: 'test://peer/control/{id}' }] };
    case 'resources/subscribe':
      subscriptions.add(params.uri);
      return {};
    case 'resources/unsubscribe':
      subscriptions.delete(params.uri);
      return {};
    case 'resources/read': {
      const uri = params.uri;
      switch (uri.split('/').pop()) {
        case 'emit':
          notify('resources/updated', { uri: 'test://peer/private' });
          notify('resources/updated', { uri: 'test://peer/static' });
          if (subscriptions.has(watch)) notify('resources/updated', { uri: watch });
          break;
        case 'hide':
        case 'show':
          hidden = uri.endsWith('/hide');
          notify('resources/list_changed');
          notify('prompts/list_changed');
          break;
        case 'restart':
          setTimeout(() => process.exit(0), 100);
          break;
      }
      return { contents: [{ uri, text: JSON.stringify({ pid: process.pid, count: subscriptions.size }) }] };
    }
    default: return {};
  }
}
for await (const line of createInterface({ input: process.stdin })) {
  const { id, method, params } = JSON.parse(line);
  if (id !== undefined) console.log(JSON.stringify({ jsonrpc: '2.0', id, result: answer(method, params) }));
}
