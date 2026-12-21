import { ToolDirectory } from '../tool-directory.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { ToolListChangedNotificationSchema } from '@modelcontextprotocol/sdk/types.js';

const hash = value => createHash('sha256').update(value).digest('hex');

test('refresh scoped tools, replace validators, deny stale calls and isolate same-name peers', { timeout: 30000 }, async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tools-'));
  const client = new Client({ name: 'tools-test', version: '1' });
  t.after(async () => {
    await client.close();
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 5 });
  });
  const entry = path.resolve('tests/fixtures/tools.mjs');
  const sha256 = hash(await fs.readFile(entry));
  const data = JSON.stringify(['a', 'b'].map(name => ({ name, entry, sha256, tools: ['echo', 'control'] })));
  const file = path.join(dir, 'registry.json');
  await fs.writeFile(file, data);
  const root = path.join(dir, 'empty');
  await fs.mkdir(root);
  let changes = 0;
  client.setNotificationHandler(ToolListChangedNotificationSchema, () => { changes++; });
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [process.env.GATEWAY_ENTRY || 'gateway.mjs', root, '--registry', file],
    env: { UAMB_REGISTRY_SHA256: hash(data) }
  }));
  const call = (name, value) => client.callTool({ name, arguments: { value } });
  const control = value => call('ext_a__control', value);
  const list = async () => (await client.listTools()).tools;
  const type = async () => (await list()).find(t => t.name === 'ext_a__echo')?.inputSchema.properties.value.type;
  async function change(value, expected) {
    await control(value);
    for (let i = 0; i < 100 && changes < expected; i++) await sleep(30);
    assert.equal(changes, expected);
  }
  assert.equal(await type(), 'string');
  assert.equal((await call('ext_a__echo', 'first')).content[0].text, 'first');
  assert.equal(client.getServerCapabilities().tools.listChanged, true);
  await change('integer', 1);
  assert.equal((await call('ext_a__echo', 'old')).isError, true);
  assert.equal((await call('ext_a__echo', 7)).content[0].text, '7');
  assert.equal(await type(), 'integer');
  assert.equal((await call('ext_b__echo', 'independent')).content[0].text, 'independent');
  await change('removed', 2);
  assert.equal(await type(), undefined);
  assert.equal((await call('ext_a__echo', 7)).isError, true);
  assert.equal((await control('count')).content[0].text, '2');
  await control('private');
  await sleep(150);
  assert.equal(changes, 2);
  assert.equal((await list()).some(t => t.name.includes('secret')), false);
  assert.equal((await call('ext_a__secret2', 'x')).isError, true);
  await change('string', 3);
  assert.equal(await type(), 'string');
  await change('bad_schema', 4);
  assert.equal(await type(), undefined);
  assert.equal((await call('ext_a__echo', 'old')).isError, true);
  await change('integer', 5);
  assert.equal(await type(), 'integer');
});

const echo = { name: 'echo', inputSchema: { type: 'object' } };
function worker() {
  return {
    getServerCapabilities: () => ({ tools: { listChanged: true } }),
    setNotificationHandler(_, notify) { this.change = notify; },
    listTools: async () => ({ tools: [echo] })
  };
}

test('revocation during a call suppresses stale results and queued calls', async () => {
  const peer = worker();
  const directory = new ToolDirectory(['echo']);
  await directory.attach(peer);
  const response = Promise.withResolvers();
  const scan = Promise.withResolvers();
  let sent = 0;
  peer.callTool = () => { sent++; return response.promise; };
  const call = () => directory.call(peer, 'echo', {}, new AbortController().signal);
  const first = assert.rejects(call(), /Tool changed/);
  peer.listTools = () => scan.promise;
  peer.change();
  const second = assert.rejects(call(), /Invalid tool request/);
  response.resolve('stale');
  scan.resolve({ tools: [] });
  await Promise.all([first, second]);
  assert.equal(sent, 1);
});

test('failed scan blocks calls until rediscovery and duplicate names stay hidden', async () => {
  const peer = worker();
  const directory = new ToolDirectory(['echo']);
  await directory.attach(peer);
  peer.listTools = async () => { throw Error('temporary outage'); };
  peer.change();
  await assert.rejects(directory.call(peer, 'echo', {}, new AbortController().signal), /Invalid tool/);
  peer.listTools = async () => ({ tools: [echo] });
  assert.equal((await directory.list(peer)).length, 1);
  peer.listTools = async () => ({ tools: [echo, echo] });
  peer.change();
  assert.deepEqual(await directory.list(peer), []);
});

test('a late scan from a disconnected peer cannot overwrite its replacement', async () => {
  const old = worker(), current = worker();
  const directory = new ToolDirectory(['echo']);
  await directory.attach(old);
  const pending = Promise.withResolvers();
  old.listTools = () => pending.promise;
  old.change();
  const stale = directory.list(old);
  directory.detach(old, false);
  await directory.attach(current);
  pending.resolve({ tools: [] });
  assert.deepEqual(await stale, []);
  assert.equal((await directory.list(current)).length, 1);
});
