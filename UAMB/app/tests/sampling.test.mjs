import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createHash, randomBytes } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { SSEClientTransport } from '@modelcontextprotocol/sdk/client/sse.js';
import { CreateMessageRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { samplingRelay } from '../sampling.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
const name = 'ext_demo__draft';
const sampling = { input: 'text', maxTokens: 64 };
const reply = text => ({ model: 'fixture', role: 'assistant', content: { type: 'text', text } });
const call = (client, text, variant, signal) => client.callTool({ name, arguments: { text, variant } }, undefined, { signal });

async function fixture(t, http = false) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'uamb-sample-'));
  const entry = path.resolve('tests/fixtures/sampling-peer.mjs');
  const file = path.join(dir, 'registry.json');
  const data = JSON.stringify([{ name: 'demo', entry, sha256: hash(await fs.readFile(entry)), tools: ['draft'], sampling }]);
  await fs.writeFile(file, data);
  const env = { UAMB_REGISTRY_SHA256: hash(data) };
  const args = [process.env.GATEWAY_ENTRY || 'gateway.mjs', dir, '--registry', file, '--audit'];
  const clients = [];
  let child, origin;
  const keys = [0, 1].map(() => randomBytes(32).toString('hex'));
  t.after(async () => {
    await Promise.allSettled(clients.map(c => c.close()));
    if (child && child.exitCode === null && child.signalCode === null) {
      const done = once(child, 'exit');
      child.kill();
      await done;
    }
    await fs.rm(dir, { recursive: true, force: true });
  });
  if (http) {
    child = spawn(process.execPath, [...args, '--sampling', '--http', '0'], { env: {
      ...process.env, ...env, UAMB_TOKENS: keys.join(','), UAMB_SCOPES: '@demo.draft,@sampling:demo;@demo.draft'
    } });
    const [line] = await once(child.stderr, 'data');
    origin = line.toString().trim().split(' ')[1];
  }
  return async (handler, { legacy = false, authorized = true } = {}) => {
    const client = new Client({ name: 'test', version: '1' }, { capabilities: handler ? { sampling: {} } : {} });
    clients.push(client);
    if (handler) client.setRequestHandler(CreateMessageRequestSchema, handler);
    const options = { requestInit: { headers: { Authorization: 'Bearer ' + keys[authorized ? 0 : 1] } } };
    const transport = !http ? new StdioClientTransport({ command: process.execPath, env,
      args: authorized ? [...args, '--sampling'] : args, stderr: 'pipe' })
      : legacy ? new SSEClientTransport(new URL('/sse', origin), options)
      : new StreamableHTTPClientTransport(new URL('/mcp', origin), options);
    let audit = '';
    if (!http) transport.stderr.on('data', chunk => audit += chunk.toString());
    await client.connect(transport);
    return { client, audit: () => audit };
  };
}

test('sampling relay rejects tool requests, repeat prompts and late replies', async () => {
  const signal = new AbortController().signal;
  const params = { messages: [{ role: 'user', content: { type: 'text', text: 'one' } }], maxTokens: 32 };
  for (const invalid of [{ tools: [] }, { metadata: {} }, { messages: [] }, { modelPreferences: {} }]) {
    const relay = samplingRelay({ sampling }, { signal, sendRequest: assert.fail });
    relay.start({ text: 'one' });
    await assert.rejects(relay.handle({ params: { ...params, ...invalid } }, { signal }), /denied/);
    await assert.rejects(relay.handle({ params }, { signal }), /denied/);
  }
  const late = Promise.withResolvers();
  const relay = samplingRelay({ sampling }, { signal, sendRequest: () => late.promise });
  relay.start({ text: 'one' });
  const pending = relay.handle({ params }, { signal });
  relay.close();
  late.resolve(reply('late'));
  await assert.rejects(pending, /denied/);
});

test('stdio sampling binds input and strips metadata, limits output and honors refusal', { timeout: 30000 }, async t => {
  const connect = await fixture(t);
  const requests = [];
  const { client, audit } = await connect(({ params }) => {
    requests.push(params);
    const text = params.messages[0].content.text;
    if (text === 'decline') throw Error('client-private');
    if (text === 'large') return reply('x'.repeat(32769));
    return { ...reply('private-output'), _meta: { private: 'client-private' } };
  });
  assert.ok((await client.listTools()).tools.some(t => t.name === name));
  const response = await call(client, 'private-input');
  assert.deepEqual(JSON.parse(response.content[0].text), reply('private-output'));
  assert.deepEqual(requests[0], { maxTokens: 64, includeContext: 'none',
    messages: [{ role: 'user', content: { type: 'text', text: 'private-input' } }] });
  for (const variant of ['system', 'budget', 'context', 'changed']) assert.ok((await call(client, 'test', variant)).isError);
  assert.equal(requests.length, 1);
  for (const text of ['decline', 'large']) {
    const denied = await call(client, text);
    assert.ok(denied.isError);
    assert.doesNotMatch(JSON.stringify(denied), /client-private/);
  }
  assert.match(audit(), /external/);
  assert.doesNotMatch(audit(), /private/);
  const disabled = await connect(assert.fail, { authorized: false });
  assert.ok(!(await disabled.client.listTools()).tools.some(tool => tool.name === name));
  assert.ok((await call(disabled.client, 'test')).isError);
});

test('HTTP and SSE sampling isolates reverse calls and requires separate token permission', { timeout: 20000 }, async t => {
  const connect = await fixture(t, true);
  const { client: a } = await connect(() => reply('a'));
  const { client: b } = await connect(() => reply('b'), { legacy: true });
  const results = await Promise.all([call(a, 'first'), call(b, 'second')]);
  assert.deepEqual(results.map(r => JSON.parse(r.content[0].text)), [reply('a'), reply('b')]);
  for (const { client } of [await connect(), await connect(assert.fail, { authorized: false })]) {
    assert.deepEqual((await client.listTools()).tools, []);
    assert.ok((await call(client, 'blocked')).isError);
  }
});

test('cancelling a tool call aborts its outstanding model request', { timeout: 20000 }, async t => {
  const connect = await fixture(t);
  const started = Promise.withResolvers(), stopped = Promise.withResolvers();
  const { client } = await connect(async (_, extra) => {
    started.resolve();
    await once(extra.signal, 'abort');
    stopped.resolve();
    return reply('late');
  });
  const controller = new AbortController();
  const pending = call(client, 'cancel', undefined, controller.signal);
  await started.promise;
  controller.abort(new Error('stop sampling'));
  await assert.rejects(pending, /stop sampling/);
  await stopped.promise;
});

test('Roots withdrawal blocks a pending sampling response and denies another attempt', async () => {
  const signal = new AbortController().signal;
  const deferred = Promise.withResolvers();
  let granted = true;
  const relay = samplingRelay({ sampling, root: { mount: 'local' } },
    { signal, sendRequest: () => deferred.promise }, mount => granted && mount === 'local');
  const request = { params: { messages: [{ role: 'user', content: { type: 'text', text: 'one' } }], maxTokens: 16 } };
  relay.start({ text: 'one' });
  const pending = relay.handle(request, { signal });
  granted = false;
  deferred.resolve(reply('withdrawn'));
  await assert.rejects(pending, /denied/);
  granted = true;
  await assert.rejects(relay.handle(request, { signal }), /denied/);
  assert.equal(relay.accepted(), false);
});
