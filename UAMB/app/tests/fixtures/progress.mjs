import { createInterface } from 'node:readline';

const write = message => console.log(JSON.stringify({ jsonrpc: '2.0', ...message }));
const active = new Map();
const cancelled = [];
const result = text => ({ content: [{ type: 'text', text }] });
const uri = 'demo://progress/report';

function start({ id, method, params }) {
  const token = params._meta?.progressToken;
  const label = params.arguments?.label ?? method;
  const emit = (progress, message = label) => {
    if (token !== undefined) write({ method: 'notifications/progress',
      params: { progressToken: token, progress, total: 2, message, _meta: { internal: true } } });
  };
  active.set(id, { label, emit });
  emit(1);
  if (label === 'wait') return;
  setTimeout(() => {
    if (!active.delete(id)) return;
    emit(2);
    const reply = method === 'resources/read' ? { contents: [{ uri, text: label }] }
      : method === 'prompts/get' ? { messages: [{ role: 'user', content: { type: 'text', text: label } }] }
      : result(label);
    write({ id, result: reply });
    emit(3, 'late');
  }, label === 'slow' ? 120 : 20);
}

for await (const line of createInterface({ input: process.stdin })) {
  const request = JSON.parse(line);
  const { id, method, params } = request;
  if (method === 'notifications/cancelled') {
    const running = active.get(params.requestId);
    if (running) {
      active.delete(params.requestId);
      cancelled.push(running.label);
      running.emit(2, 'cancelled-late');
      write({ id: params.requestId, result: result('cancelled-late') });
    }
    continue;
  }
  if (id === undefined) continue;
  switch (method) {
    case 'initialize':
      write({ id, result: { protocolVersion: params.protocolVersion,
        capabilities: { tools: {}, resources: {}, prompts: {} }, serverInfo: { name: 'progress', version: '1' } } });
      break;
    case 'tools/list':
      write({ id, result: { tools: [{ name: 'run', inputSchema: {
        type: 'object', properties: { label: { type: 'string' } }, required: ['label']
      } }] } });
      break;
    case 'resources/list': write({ id, result: { resources: [{ name: 'report', uri }] } }); break;
    case 'prompts/list': write({ id, result: { prompts: [{ name: 'ask' }] } }); break;
    default:
      if (params?.arguments?.label === 'status') {
        write({ id, result: result(JSON.stringify({ cancelled, token: params._meta?.progressToken ?? null })) });
      } else start(request);
  }
}
