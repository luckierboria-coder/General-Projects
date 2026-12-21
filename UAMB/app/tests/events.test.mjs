import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { SSEClientTransport } from '@modelcontextprotocol/sdk/client/sse.js';
import { ResourceUpdatedNotificationSchema, ResourceListChangedNotificationSchema,
  PromptListChangedNotificationSchema } from '@modelcontextprotocol/sdk/types.js';

const hash = data => createHash('sha256').update(data).digest('hex');
const uri = 'uamb://demo/resource/watch';
const catalog = [
  { kind: 'resource', alias: 'watch', target: 'test://peer/watch', subscribe: true },
  { kind: 'resource', alias: 'static', target: 'test://peer/static' },
  { kind: 'template', alias: 'control', target: 'test://peer/control/{id}' },
  { kind: 'prompt', alias: 'ask', target: 'ask' },
  { kind: 'prompt', alias: 'static', target: 'static' }
];

async function until(check) {
  for (let i = 0; i < 150; i++) {
    if (check()) return;
    await sleep(50);
  }
  assert.fail('Notification deadline expired: ' + check);
}

async function control(client, id) {
  const result = await client.readResource({ uri: 'uamb://demo/template/control/' + id });
  return JSON.parse(result.contents[0].text);
}

test('session-scoped updates, filtered list changes and subscription recovery', { timeout: 40000 }, async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'events-'));
  const root = path.join(dir, 'root');
  await fs.mkdir(root);
  const entry = path.resolve('tests/fixtures/events.mjs');
  const file = path.join(dir, 'registry.json');
  const data = JSON.stringify([{ name: 'demo', entry, sha256: hash(await fs.readFile(entry)), catalog }]);
  await fs.writeFile(file, data);
  const key = randomBytes(32).toString('hex');
  const child = spawn(process.execPath, [process.env.GATEWAY_ENTRY || 'gateway.mjs', root, '--http', '0', '--registry', file],
    { env: { ...process.env, UAMB_TOKENS: key, UAMB_REGISTRY_SHA256: hash(data),
      UAMB_SCOPES: catalog.map(item => '@demo:' + item.kind + ':' + item.alias).join(',') } });
  const clients = [];
  t.after(async () => {
    await Promise.allSettled(clients.map(async ({ client, transport }) => {
      try { await transport.terminateSession?.(); } finally { await client.close(); }
    }));
    if (child.exitCode === null && child.signalCode === null) {
      const exit = once(child, 'exit');
      child.kill();
      await exit;
    }
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 5 });
  });
  const [line] = await once(child.stderr, 'data');
  const origin = line.toString().trim().split(' ')[1];
  for (const legacy of [false, true]) {
    const requestInit = { headers: { Authorization: 'Bearer ' + key } };
    const transport = legacy ? new SSEClientTransport(new URL('/sse', origin), { requestInit })
      : new StreamableHTTPClientTransport(new URL('/mcp', origin), { requestInit });
    const client = new Client({ name: 'test', version: '1' });
    const seen = { client, transport, updates: [], resources: 0, prompts: 0 };
    clients.push(seen);
    client.setNotificationHandler(ResourceUpdatedNotificationSchema, msg => { seen.updates.push(msg.params.uri); });
    client.setNotificationHandler(ResourceListChangedNotificationSchema, () => { seen.resources++; });
    client.setNotificationHandler(PromptListChangedNotificationSchema, () => { seen.prompts++; });
    await client.connect(transport);
    assert.equal(client.getServerCapabilities().resources.subscribe, true);
    assert.equal(client.getServerCapabilities().resources.listChanged, true);
    assert.equal(client.getServerCapabilities().prompts.listChanged, true);
    await assert.rejects(client.subscribeResource({ uri: 'uamb://demo/resource/static' }));
    await assert.rejects(client.subscribeResource({ uri: 'test://peer/watch' }));
    await client.subscribeResource({ uri });
  }
  const [a, b] = clients;
  const original = await control(a.client, 'emit');
  await until(() => a.updates.length === 1);
  assert.deepEqual(a.updates, [uri]);
  assert.deepEqual(b.updates, []);
  await control(a.client, 'restart');
  await until(() => a.updates.length === 2);
  const resumed = await control(a.client, 'emit');
  assert.notEqual(resumed.pid, original.pid);
  assert.equal(resumed.count, 1);
  await until(() => a.updates.length === 3);
  await a.client.unsubscribeResource({ uri });
  assert.equal((await control(a.client, 'emit')).count, 0);
  await control(b.client, 'emit');
  await until(() => b.updates.length === 1);
  assert.deepEqual(a.updates, [uri, uri, uri]);
  await control(b.client, 'hide');
  await until(() => b.resources === 1 && b.prompts === 1);
  await assert.rejects(b.client.readResource({ uri }));
  assert.equal((await b.client.listPrompts()).prompts.length, 1);
  assert.equal((await a.client.listPrompts()).prompts.length, 2);
  await control(b.client, 'show');
  await until(() => b.resources === 2 && b.prompts === 2);
  assert.equal((await b.client.listResources()).resources.length, 2);
  assert.equal((await control(b.client, 'emit')).count, 0);
  assert.deepEqual(b.updates, [uri]);
  assert.equal(a.resources + a.prompts, 0);
  // No active subscription means no background reconnect. A new subscription must still work.
  await control(a.client, 'restart');
  await sleep(500);
  await a.client.subscribeResource({ uri });
  assert.equal((await control(a.client, 'emit')).count, 1);
  await until(() => a.updates.length === 4);
});

test('stdio denies reconnect if the approved entry was replaced', { timeout: 25000 }, async t => {
  const { StdioClientTransport } = await import('@modelcontextprotocol/sdk/client/stdio.js');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'events-pin-'));
  const client = new Client({ name: 'pin-test', version: '1' });
  t.after(async () => {
    await client.close();
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });
  const entry = path.join(dir, 'peer', 'events.mjs');
  await fs.mkdir(path.dirname(entry));
  await fs.copyFile('tests/fixtures/events.mjs', entry);
  const root = path.join(dir, 'empty');
  await fs.mkdir(root);
  const file = path.join(dir, 'registry.json');
  const data = JSON.stringify([{ name: 'demo', entry, sha256: hash(await fs.readFile(entry)), catalog }]);
  await fs.writeFile(file, data);
  const updates = [];
  client.setNotificationHandler(ResourceUpdatedNotificationSchema, msg => { updates.push(msg.params.uri); });
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [process.env.GATEWAY_ENTRY || 'gateway.mjs', root, '--registry', file],
    env: { UAMB_REGISTRY_SHA256: hash(data) }
  }));
  await client.subscribeResource({ uri });
  await fs.appendFile(entry, '\n// changed entry\n');
  await control(client, 'restart');
  await sleep(1100);
  await assert.rejects(client.readResource({ uri }));
  assert.deepEqual(updates, []);
  await client.ping();
});
