import { progressScope } from '../progress.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { SSEClientTransport } from '@modelcontextprotocol/sdk/client/sse.js';

const hash = value => createHash('sha256').update(value).digest('hex');
async function fixture(t, http) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'uamb-progress-'));
  const root = path.join(dir, 'root');
  await fs.mkdir(root);
  const file = path.join(dir, 'registry.json');
  const entry = path.resolve('tests/fixtures/progress.mjs');
  const data = JSON.stringify([{ name: 'demo', entry, sha256: hash(await fs.readFile(entry)), tools: ['run'],
    catalog: [{ kind: 'resource', alias: 'report', target: 'demo://progress/report' },
      { kind: 'prompt', alias: 'ask', target: 'ask' }] }]);
  await fs.writeFile(file, data);
  const env = { UAMB_REGISTRY_SHA256: hash(data) };
  const args = [process.env.GATEWAY_ENTRY || 'gateway.mjs', root, '--registry', file];
  const clients = [];
  let child, origin, requestInit;
  t.after(async () => {
    await Promise.allSettled(clients.map(async ([client, transport]) => {
      try { await transport.terminateSession?.(); } finally { await client.close(); }
    }));
    if (child && child.exitCode === null && child.signalCode === null) {
      const exit = once(child, 'exit');
      child.kill();
      await exit;
    }
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 10 });
  });
  if (http) {
    const key = randomBytes(32).toString('hex');
    child = spawn(process.execPath, [...args, '--http', '0'], { env: {
      ...process.env, ...env, UAMB_TOKENS: key, UAMB_SCOPES: '@demo.run'
    } });
    const [line] = await once(child.stderr, 'data');
    origin = line.toString().trim().split(' ')[1];
    requestInit = { headers: { Authorization: 'Bearer ' + key } };
  }
  return async (legacy = false) => {
    const client = new Client({ name: 'progress-test', version: '1' });
    const transport = !http ? new StdioClientTransport({ command: process.execPath, args, env })
      : legacy ? new SSEClientTransport(new URL('/sse', origin), { requestInit })
      : new StreamableHTTPClientTransport(new URL('/mcp', origin), { requestInit });
    clients.push([client, transport]);
    await client.connect(transport);
    return client;
  };
}

const run = (client, label, options) => client.callTool({
  name: 'ext_demo__run', arguments: { label }
}, undefined, options);

async function verify(label, invoke) {
  const events = [];
  await invoke({ onprogress: event => events.push(event) });
  assert.deepEqual(events, [1, 2].map(progress => ({ progress, total: 2, message: label })));
}

test('overlapping tool, resource and prompt progress is routed per request', { timeout: 25000 }, async t => {
  const connect = await fixture(t, false);
  const client = await connect();
  await Promise.all([
    verify('slow', options => run(client, 'slow', options)),
    verify('fast', options => run(client, 'fast', options)),
    verify('resources/read', options => client.readResource({ uri: 'uamb://demo/resource/report' }, options)),
    verify('prompts/get', options => client.getPrompt({ name: 'ext_demo__ask' }, options))
  ]);
  const status = JSON.parse((await run(client, 'status')).content[0].text);
  assert.equal(status.token, null);
});

test('cancellation reaches only its worker request and suppresses late events', { timeout: 25000 }, async t => {
  const connect = await fixture(t, false);
  const client = await connect();
  await checkCancel(client);
});

async function checkCancel(client) {
  const events = [];
  const controller = new AbortController();
  const cancelled = run(client, 'wait', {
    signal: controller.signal, timeout: 5000,
    onprogress(event) { events.push(event.message); controller.abort(new Error('stop-test')); }
  });
  await Promise.all([
    assert.rejects(cancelled, /stop-test/),
    verify('slow', options => run(client, 'slow', options))
  ]);
  const status = JSON.parse((await run(client, 'status')).content[0].text);
  assert.deepEqual(status.cancelled, ['wait']);
  await delay(30);
  assert.deepEqual(events, ['wait']);
}

test('HTTP and SSE isolate identical client request IDs across sessions', { timeout: 30000 }, async t => {
  const connect = await fixture(t, true);
  const a = await connect();
  const b = await connect(true);
  await Promise.all([
    verify('http', options => run(a, 'http', options)),
    verify('legacy', options => run(b, 'legacy', options))
  ]);
  await Promise.all([checkCancel(a), checkCancel(b)]);
});

test('zero and string tokens stay distinct, duplicate live tokens fail and late callbacks are ignored', async () => {
  const scope = progressScope();
  const notifications = [];
  const controller = new AbortController();
  const extra = progressToken => ({
    _meta: { progressToken }, signal: controller.signal,
    sendNotification: async ({ params }) => { notifications.push(params); }
  });
  const done = Promise.withResolvers();
  let report;
  const request = scope(async (_, { onprogress }) => {
    report = onprogress;
    report({ progress: 0, message: 'start', _meta: { private: true } });
    report({ progress: 0, message: 'duplicate' });
    report({ progress: -1, message: 'regression' });
    await done.promise;
  });
  const active = request({}, extra(0));
  await assert.rejects(request({}, extra(0)), /already in use/);
  const other = scope(async (_, { onprogress }) => onprogress({ progress: 1 }));
  await other({}, extra('0'));
  done.resolve();
  await active;
  report({ progress: 10 });
  assert.deepEqual(notifications, [
    { progressToken: 0, progress: 0, message: 'start' },
    { progressToken: '0', progress: 1 }
  ]);
  await other({}, extra(0));
  assert.equal(notifications.length, 3);
});

test('abort drops queued progress before delivery', async () => {
  const controller = new AbortController();
  const sent = [];
  const forward = progressScope()(async (_, { onprogress }) => {
    onprogress({ progress: 1 });
    onprogress({ progress: 2 });
    controller.abort();
    onprogress({ progress: 3 });
  });
  await forward({}, {
    _meta: { progressToken: 'test' }, signal: controller.signal,
    sendNotification: async ({ params }) => { sent.push(params.progress); await delay(10); }
  });
  assert.deepEqual(sent, [1]);
});
