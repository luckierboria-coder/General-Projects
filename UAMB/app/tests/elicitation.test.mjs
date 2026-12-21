import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash, randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { SSEClientTransport } from '@modelcontextprotocol/sdk/client/sse.js';
import { ElicitRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { formSpec, formRelay } from '../elicitation.mjs';

const form = { message: 'Choose a format', requestedSchema: { type: 'object', properties: {
  ok: { type: 'boolean' }, format: { type: 'string', enum: ['json', 'csv'] }
}, required: ['ok', 'format'] } };
const hash = data => createHash('sha256').update(data).digest('hex');
const name = 'ext_demo__choose';
const call = (client, scenario = '') => client.callTool({ name, arguments: { scenario } });
const accept = format => ({ action: 'accept', content: { ok: true, format } });

async function fixture(t, http = false) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'uamb-form-'));
  const clients = [];
  let child;
  t.after(async () => {
    await Promise.allSettled(clients.map(client => client.close()));
    if (child && child.exitCode === null && child.signalCode === null) {
      const done = once(child, 'exit');
      child.kill();
      await done;
    }
    await fs.rm(dir, { recursive: true, force: true });
  });
  const file = path.join(dir, 'registry.json');
  const entry = path.resolve('tests/fixtures/form-peer.mjs');
  const data = JSON.stringify([{ name: 'demo', tools: ['choose'], entry, sha256: hash(await fs.readFile(entry)),
    args: [JSON.stringify(form)], form }]);
  await fs.writeFile(file, data);
  const args = [process.env.GATEWAY_ENTRY || 'gateway.mjs', dir, '--registry', file, '--audit'];
  const env = { UAMB_REGISTRY_SHA256: hash(data) };
  const key = randomBytes(32).toString('hex');
  let origin;
  if (http) {
    child = spawn(process.execPath, [...args, '--http', '0'], { env: { ...process.env, ...env,
      UAMB_TOKENS: key, UAMB_SCOPES: '@demo.choose' } });
    const [line] = await once(child.stderr, 'data');
    origin = line.toString().trim().split(' ')[1];
  }
  return async (capabilities, handler, legacy = false) => {
    const client = new Client({ name: 'form-test', version: '1' }, { capabilities });
    clients.push(client);
    if (handler) client.setRequestHandler(ElicitRequestSchema, handler);
    const options = { requestInit: { headers: { Authorization: 'Bearer ' + key } } };
    const transport = !http ? new StdioClientTransport({ command: process.execPath, args, env, stderr: 'pipe' })
      : legacy ? new SSEClientTransport(new URL('/sse', origin), options)
      : new StreamableHTTPClientTransport(new URL('/mcp', origin), options);
    let log = '';
    if (!http) transport.stderr.on('data', chunk => log += chunk.toString());
    await client.connect(transport);
    return { client, logs: () => log };
  };
}

test('form policy rejects unsafe fields and strips declined data, metadata and repeat prompts', async () => {
  assert.throws(() => formSpec.parse({ ...form, requestedSchema: { type: 'object',
    properties: { text: { type: 'string' } }, required: ['text'] } }));
  const item = { form, name: 'demo', tools: ['choose'] };
  const signal = new AbortController().signal;
  for (const action of ['decline', 'cancel', 'accept']) {
    let sent = 0;
    const relay = formRelay(item, { signal, sendRequest: async () => {
      sent++;
      return { ...accept('csv'), action, _meta: { secret: 'private' } };
    } });
    assert.deepEqual(await relay.handle({ params: form }, { signal }), { action: 'cancel' });
    relay.start();
    assert.deepEqual(await relay.handle({ params: form }, { signal }), action === 'accept' ? accept('csv') : { action });
    assert.deepEqual(await relay.handle({ params: form }, { signal }), { action: 'cancel' });
    assert.equal(sent, 1);
  }
});

test('stdio pins the form, denies invalid replies, and keeps answers out of audit', { timeout: 30000 }, async t => {
  const connect = await fixture(t);
  let answer = accept('csv');
  const prompts = [];
  const { client, logs } = await connect({ elicitation: {} }, request => {
    prompts.push(request.params);
    return answer;
  });
  assert.ok((await client.listTools()).tools.some(tool => tool.name === name));
  assert.deepEqual(JSON.parse((await call(client)).content[0].text), answer);
  assert.equal(prompts[0].message, '[demo/choose] Choose a format');
  assert.doesNotMatch(JSON.stringify(prompts), /PEER_PRIVATE/);
  for (const scenario of ['changed', 'schema']) assert.ok((await call(client, scenario)).isError);
  assert.equal(prompts.length, 1);
  for (answer of [{ action: 'cancel' }, { action: 'decline' }, accept('other'),
    { action: 'accept', content: { ok: true, format: 'csv', extra: 'private' } }]) {
    assert.ok((await call(client)).isError);
  }
  assert.match(logs(), /external/);
  assert.doesNotMatch(logs(), /csv|private|PEER_PRIVATE|Choose a format/);
});

test('concurrent HTTP and SSE forms stay isolated, unsupported clients see no form tools', { timeout: 25000 }, async t => {
  const connect = await fixture(t, true);
  const caps = { elicitation: { form: {} } };
  const { client: a } = await connect(caps, () => accept('csv'));
  const { client: b } = await connect(caps, () => accept('json'), true);
  const results = await Promise.all([call(a), call(b)]);
  assert.deepEqual(results.map(r => JSON.parse(r.content[0].text)), [accept('csv'), accept('json')]);
  for (const capabilities of [{}, { elicitation: { url: {} } }]) {
    const { client } = await connect(capabilities);
    assert.deepEqual((await client.listTools()).tools, []);
    assert.ok((await call(client)).isError);
  }
});

test('closing the originating worker aborts the reverse request and discards a late answer', async () => {
  const signal = new AbortController().signal;
  const late = Promise.withResolvers();
  let received;
  const relay = formRelay({ form, name: 'demo', tools: ['choose'] }, {
    signal, sendRequest: (_, __, options) => {
      received = options.signal;
      return late.promise;
    }
  });
  relay.start();
  const response = relay.handle({ params: form }, { signal });
  relay.close();
  assert.ok(received.aborted);
  late.resolve(accept('csv'));
  assert.deepEqual(await response, { action: 'cancel' });
  assert.equal(relay.accepted(), false);
});

test('client cancellation stops an open prompt and the next request can proceed', { timeout: 20000 }, async t => {
  const connect = await fixture(t);
  const started = Promise.withResolvers();
  const stopped = Promise.withResolvers();
  let first = true;
  const { client } = await connect({ elicitation: { form: {} } }, async (_, extra) => {
    if (!first) return accept('json');
    first = false;
    started.resolve();
    await once(extra.signal, 'abort');
    stopped.resolve();
    return { action: 'cancel' };
  });
  const controller = new AbortController();
  const pending = client.callTool({ name, arguments: {} }, undefined, { signal: controller.signal });
  await started.promise;
  controller.abort(new Error('stop form'));
  await assert.rejects(pending, /stop form/);
  await stopped.promise;
  assert.deepEqual(JSON.parse((await call(client)).content[0].text), accept('json'));
});
