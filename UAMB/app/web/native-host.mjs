// Adapted from bundled/browser-companion/native-host.mjs (MIT).
// Chrome Native Messaging host. Only the paired extension can use these narrow commands.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=path.dirname(fileURLToPath(import.meta.url));
const manifest=JSON.parse(fs.readFileSync(path.join(root,'extension','manifest.json'),'utf8'));
const extensionId=createHash('sha256').update(Buffer.from(manifest.key,'base64')).digest('hex').slice(0,32).replace(/[0-9a-f]/g,c=>String.fromCharCode(97+parseInt(c,16)));
if(process.argv[2]!==('chrome-extension://'+extensionId+'/'))process.exit(2);
const max=64*1024;
function send(value){
 const payload=Buffer.from(JSON.stringify(value));
 if(payload.length>max)return;
 const head=Buffer.alloc(4);head.writeUInt32LE(payload.length);
 process.stdout.write(Buffer.concat([head,payload]));
}
import { tmpdir } from 'node:os';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { connection, validate } from './extension/request.mjs';

const client = new Client({ name: 'uamb-web', version: '0.1.0' });
const abort = new AbortController();
let done = false;
async function run(message) {
  const mode = validate(message.request);
  const shared = mode === 'shared';
  if (shared) connection(message.url, message.token);
  const dir = shared ? null : fs.mkdtempSync(path.join(tmpdir(), 'uamb-web-'));
  let transport;
  try {
    transport = shared ? new StreamableHTTPClientTransport(new URL(message.url), {
      requestInit: { headers: { Authorization: 'Bearer ' + message.token }, redirect: 'error' },
      reconnectionOptions: { maxRetries: 0, initialReconnectionDelay: 1000, maxReconnectionDelay: 1000, reconnectionDelayGrowFactor: 1 }
    }) : new StdioClientTransport({
      command: process.execPath, args: [path.join(root, '..', 'gateway.mjs'), dir, '--terminal'], stderr: 'ignore'
    });
    const signal = abort.signal;
    await client.connect(transport, { timeout: 5000, signal });
    signal.throwIfAborted();
    const result = await client.callTool({ name: message.request.tool, arguments: message.request.arguments },
      undefined, { timeout: 14000, signal });
    const value = result.content?.map(part => part.type === 'text' ? part.text : '').join('\n').trim();
    if (result.isError || !value || Buffer.byteLength(JSON.stringify(value)) > 48000 ||
        (!shared && !/^v\d+\.\d+\.\d+$/.test(value))) throw Error('Invalid result');
    return { ok: true, value };
  } finally {
    if (shared && transport?.sessionId) await transport.terminateSession().catch(() => {});
    await client.close();
    if (dir) fs.rmdirSync(dir);
  }
}

let buffer = Buffer.alloc(0);
let started = false;
const timer = setTimeout(() => { abort.abort(); process.exit(3); }, 25000);
process.stdin.on('end', () => {
  if (!started) process.exit(0);
  abort.abort();
  if (done) clearTimeout(timer);
});
process.stdin.on('data', chunk => {
  if (started) return;
  buffer = Buffer.concat([buffer, chunk]);
  if (buffer.length < 4) return;
  const size = buffer.readUInt32LE(0);
  if (!size || size > 24576 || buffer.length > size + 4) process.exit(3);
  if (buffer.length !== size + 4) return;
  started = true;
  let message;
  try { message = JSON.parse(buffer.subarray(4).toString()); } catch { process.exit(3); }
  run(message).then(send, () => send({ ok: false })).finally(() => {
    done = true;
    if (abort.signal.aborted) clearTimeout(timer);
  });
});
