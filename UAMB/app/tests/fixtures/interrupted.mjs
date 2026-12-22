// Each invocation is recorded by a loopback observer before the simulated crash.
import { createInterface } from 'node:readline';
import { connect } from 'node:net';
import { once } from 'node:events';

const observer = connect(Number(process.argv[2]), '127.0.0.1');
await once(observer, 'connect');
observer.write('start ' + process.pid + '\n');
const schema = { type: 'object', properties: { step: { type: 'string' } }, required: ['step'] };
for await (const line of createInterface({ input: process.stdin })) {
  const { id, method, params } = JSON.parse(line);
  if (id === undefined) continue;
  let result = {};
  if (method === 'initialize') {
    result = { protocolVersion: params.protocolVersion, capabilities: { tools: {} },
      serverInfo: { name: 'interrupt-test', version: '1' } };
  } else if (method === 'tools/list') {
    result = { tools: [{ name: 'work', inputSchema: schema }] };
  } else if (method === 'tools/call') {
    const step = params.arguments.step;
    observer.write(step + '\n');
    if (step === 'crash') {
      observer.end(() => process.exit(2));
      break;
    }
    if (step === 'hold') {
      // Deliberately ignore EOF and cancellation. The gateway must retire this process.
      setInterval(() => {}, 1000);
      continue;
    }
    result = { content: [{ type: 'text', text: step }] };
  }
  console.log(JSON.stringify({ jsonrpc: '2.0', id, result }));
}
observer.end();
