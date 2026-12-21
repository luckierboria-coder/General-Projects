import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { discover, validateCatalog } from '../catalog.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
const info = { name: 'test', version: '1' };
const entry = path.resolve('tests/fixtures/catalog.mjs');
const catalog = [
  { kind: 'resource', alias: 'intro', target: 'demo://shared/readme' },
  { kind: 'template', alias: 'doc', target: 'demo://shared/docs/{id}' },
  { kind: 'prompt', alias: 'question', target: 'ask' },
  { kind: 'prompt', alias: 'absent', target: 'missing' }
];

async function setup() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'catalog-'));
  const file = path.join(dir, 'registry.json');
  const sha256 = hash(await fs.readFile(entry));
  const data = JSON.stringify(['one', 'two'].map(name => ({ name, entry, sha256, args: [name], catalog })));
  await fs.writeFile(file, data);
  const root = path.join(dir, 'project');
  await fs.mkdir(root);
  return {
    env: { UAMB_REGISTRY_SHA256: hash(data) },
    args: [process.env.GATEWAY_ENTRY || 'gateway.mjs', root, '--registry', file],
    cleanup: () => fs.rm(dir, { recursive: true, force: true, maxRetries: 5 })
  };
}

test('reject duplicate aliases and broad templates', () => {
  assert.throws(() => validateCatalog({ name: 'a', catalog: [...catalog, catalog[0]] }));
  for (const target of ['file:///{+path}', 'demo://{host}/{id}', 'demo://data/{id}/suffix']) {
    assert.throws(() => validateCatalog({ name: 'a', catalog: [{ ...catalog[1], target }] }));
  }
});

test('failed optional discovery does not hide independent grants', async () => {
  const peer = {
    getServerCapabilities: () => ({ resources: {}, prompts: {} }),
    listResources: async () => { throw Error('unsupported'); },
    listResourceTemplates: async () => ({ resourceTemplates: [] }),
    listPrompts: async () => ({ prompts: [{ name: 'ask' }] })
  };
  const found = await discover(peer, { catalog });
  assert.deepEqual([...found.keys()], [catalog[2]]);
});

test('stdio routes identical peer catalogs, including paginated resources', { timeout: 20000 }, async t => {
  const setupData = await setup();
  const client = new Client(info);
  t.after(async () => { await client.close(); await setupData.cleanup(); });
  await client.connect(new StdioClientTransport({ command: process.execPath, ...setupData }));
  assert.ok(client.getServerCapabilities().resources);
  assert.ok(client.getServerCapabilities().prompts);
  assert.equal(client.getServerCapabilities().resources.subscribe, undefined);
  assert.equal(client.getServerCapabilities().resources.listChanged, undefined);
  assert.equal(client.getServerCapabilities().prompts.listChanged, undefined);
  const resources = (await client.listResources()).resources;
  const templates = (await client.listResourceTemplates()).resourceTemplates;
  const prompts = (await client.listPrompts()).prompts;
  assert.deepEqual([resources.length, templates.length, prompts.length], [2, 2, 2]);
  assert.equal(new Set(resources.map(r => r.name)).size, 2);
  assert.equal(new Set(templates.map(r => r.name)).size, 2);
  for (const name of ['one', 'two']) {
    const uri = 'uamb://' + name + '/resource/intro';
    const template = 'uamb://' + name + '/template/doc/';
    const prompt = 'ext_' + name + '__question';
    assert.ok(resources.some(r => r.uri === uri));
    assert.ok(templates.some(r => r.uriTemplate === template + '{id}'));
    assert.ok(prompts.some(p => p.name === prompt));
    const { contents } = await client.readResource({ uri });
    assert.equal(contents[0].uri, uri);
    assert.equal(contents[0].text, name + ':demo://shared/readme');
    const doc = await client.readResource({ uri: template + 'item_42' });
    assert.equal(doc.contents[0].text, name + ':demo://shared/docs/item_42');
    const result = await client.getPrompt({ name: prompt, arguments: { topic: '你好' } });
    assert.equal(result.messages[0].content.text, name + ':你好');
    assert.equal(result.messages[1].content.resource.uri, uri);
    await assert.rejects(client.getPrompt({ name: prompt }));
    await assert.rejects(client.getPrompt({ name: prompt, arguments: { topic: 'x', extra: 'y' } }));
    for (const id of ['../x', '%2e%2e', 'x?y', 'mismatch', '']) {
      await assert.rejects(client.readResource({ uri: template + id }));
    }
  }
  await assert.rejects(client.readResource({ uri: 'demo://shared/private' }));
  await assert.rejects(client.getPrompt({ name: 'ext_one__private' }));
});

test('HTTP scopes restrict discovery, reads, capabilities and embedded resources', { timeout: 25000 }, async t => {
  const { env, args, cleanup } = await setup();
  const keys = Array.from({ length: 3 }, () => randomBytes(32).toString('hex'));
  const child = spawn(process.execPath, [...args, '--http', '0'], {
    env: { ...process.env, ...env, UAMB_TOKENS: keys.join(','),
      UAMB_SCOPES: '@one:resource:intro;@two:prompt:question;@one:prompt:absent' }
  });
  const clients = [];
  t.after(async () => {
    await Promise.allSettled(clients.map(async ([c, transport]) => {
      try { await transport.terminateSession(); } finally { await c.close(); }
    }));
    if (child.exitCode === null && child.signalCode === null) {
      const exit = once(child, 'exit');
      child.kill();
      await exit;
    }
    await cleanup();
  });
  const [line] = await once(child.stderr, 'data');
  const url = new URL(line.toString().trim().split(' ')[1] + '/mcp');
  for (const key of keys) {
    const client = new Client(info);
    const transport = new StreamableHTTPClientTransport(url, {
      requestInit: { headers: { Authorization: 'Bearer ' + key } }
    });
    clients.push([client, transport]);
    await client.connect(transport);
  }
  const [reader, writer, empty] = clients.map(([client]) => client);
  assert.equal(reader.getServerCapabilities().tools, undefined);
  assert.equal(reader.getServerCapabilities().prompts, undefined);
  assert.equal(writer.getServerCapabilities().resources, undefined);
  assert.equal(empty.getServerCapabilities().prompts, undefined);
  assert.deepEqual((await reader.listResources()).resources.map(r => r.uri), ['uamb://one/resource/intro']);
  assert.equal((await reader.listResourceTemplates()).resourceTemplates.length, 0);
  await assert.rejects(reader.readResource({ uri: 'uamb://two/resource/intro' }));
  await assert.rejects(reader.readResource({ uri: 'uamb://one/template/doc/123' }));
  assert.deepEqual((await writer.listPrompts()).prompts.map(p => p.name), ['ext_two__question']);
  await assert.rejects(writer.getPrompt({ name: 'ext_two__question', arguments: { topic: 'secret' } }));
});
