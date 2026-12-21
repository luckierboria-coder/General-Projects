import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { SSEClientTransport } from '@modelcontextprotocol/sdk/client/sse.js';
import { ListRootsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { validateRootBindings } from '../registry.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
const uri = dir => pathToFileURL(dir).href;

test('strict registry requires pinned, disjoint, tool-only grants', () => {
  const dir = path.resolve('fixtures');
  const root = { mount: 'local', path: path.join(dir, 'project') };
  const mounts = new Map([[root.mount, root.path]]);
  const item = { entry: path.join(dir, 'package', 'index.js'), root, catalog: [] };
  validateRootBindings([item], mounts);
  assert.throws(() => validateRootBindings([item]));
  for (const change of [{ root: undefined }, { root: { ...root, mount: 'wrong' } },
    { root: { ...root, path: dir } }, { catalog: [{}] }, { entry: path.join(root.path, 'bad.js') }]) {
    assert.throws(() => validateRootBindings([{ ...item, ...change }], mounts));
  }
  mounts.set('nested', path.join(root.path, 'sub'));
  assert.throws(() => validateRootBindings([item], mounts));
});

test('two peers receive only pinned roots, with independent token grants and withdrawal', { timeout: 45000 }, async t => {
  const dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'uamb peers-')));
  let child;
  const clients = [];
  t.after(async () => {
    await Promise.allSettled(clients.map(client => client.close()));
    if (child && child.exitCode === null && child.signalCode === null) {
      const exit = once(child, 'exit');
      child.kill();
      await exit;
    }
    await fs.rm(dir, { recursive: true, force: true });
  });
  const dirs = [path.join(dir, 'local #1'), path.join(dir, 'docs')];
  const items = [];
  for (const [i, mount] of ['local', 'docs'].entries()) {
    await fs.mkdir(dirs[i]);
    await fs.writeFile(path.join(dirs[i], 'demo.txt'), mount);
    const pkg = path.join(dir, 'package' + i);
    await fs.mkdir(pkg);
    const entry = path.join(pkg, 'peer.mjs');
    await fs.copyFile('tests/fixtures/roots-peer.mjs', entry);
    items.push({ name: mount, entry, tools: ['inspect'], args: [path.join(dirs[1-i], 'demo.txt')],
      sha256: hash(await fs.readFile(entry)), root: { mount, path: dirs[i] } });
  }
  const registry = path.join(dir, 'registry.json');
  const data = JSON.stringify(items);
  await fs.writeFile(registry, data);
  const keys = [0, 1].map(() => randomBytes(32).toString('hex'));
  child = spawn(process.execPath, [process.env.GATEWAY_ENTRY || 'gateway.mjs', dirs[0],
    '--mount', 'docs', dirs[1], '--registry', registry, '--client-roots', '--http', '0'],
    { env: { ...process.env, UAMB_REGISTRY_SHA256: hash(data), UAMB_TOKENS: keys.join(','),
      UAMB_SCOPES: 'local,docs,@local.inspect,@docs.inspect;docs,@local.inspect,@docs.inspect' } });
  const [line] = await once(child.stderr, 'data');
  const origin = line.toString().trim().split(' ')[1];
  const declared = dirs.map(path => ({ uri: uri(path), name: 'PRIVATE', _meta: { secret: 'PRIVATE' } }));
  let selected = [...declared, { uri: uri(dir) }];
  for (const [i, key] of keys.entries()) {
    const client = new Client({ name: 'roots-check', version: '1' }, { capabilities: { roots: { listChanged: true } } });
    clients.push(client);
    client.setRequestHandler(ListRootsRequestSchema, () => ({ roots: i ? declared : selected }));
    const config = { requestInit: { headers: { Authorization: 'Bearer ' + key } } };
    await client.connect(i ? new SSEClientTransport(new URL('/sse', origin), config)
      : new StreamableHTTPClientTransport(new URL('/mcp', origin), config));
  }
  const [a, b] = clients;
  const tools = async client => (await client.listTools()).tools.map(t => t.name).sort();
  assert.deepEqual(await tools(a), ['docs_read_file', 'ext_docs__inspect', 'ext_local__inspect', 'local_read_file']);
  assert.deepEqual(await tools(b), ['docs_read_file', 'ext_docs__inspect']);
  const call = (client, mount, onprogress) => client.callTool({
    name: 'ext_' + mount + '__inspect', arguments: { wait: !!onprogress }
  }, undefined, { onprogress });
  assert.ok((await call(b, 'local')).isError);
  for (const [i, name] of ['local', 'docs'].entries()) {
    const result = JSON.parse((await call(a, name)).content[0].text);
    assert.deepEqual(result.roots, [{ uri: uri(dirs[i]) }]);
    assert.equal(result.own, name);
    assert.equal(result.blocked, true);
  }
  const started = Promise.withResolvers();
  const pending = call(a, 'local', () => started.resolve());
  await started.promise;
  selected = [];
  await a.sendRootsListChanged();
  assert.ok((await pending).isError);
  assert.deepEqual(await tools(a), []);
  assert.ok((await call(a, 'docs')).isError);
  assert.equal(JSON.parse((await call(b, 'docs')).content[0].text).own, 'docs');
});
