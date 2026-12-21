import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { SSEClientTransport } from '@modelcontextprotocol/sdk/client/sse.js';
import { ListRootsRequestSchema, ToolListChangedNotificationSchema } from '@modelcontextprotocol/sdk/types.js';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';

const names = async client => (await client.listTools()).tools.map(t => t.name).sort();
const read = (client, root) => client.callTool({ name: root + '_read_file', arguments: { path: 'sample.txt' } });
const uri = dir => ({ uri: pathToFileURL(dir).href });

async function fixture(t) {
  const dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'uamb roots-')));
  const local = path.join(dir, '中文 #1');
  const docs = path.join(dir, 'docs');
  for (const base of [local, docs]) {
    await fs.mkdir(base);
    await fs.writeFile(path.join(base, 'sample.txt'), path.basename(base));
  }
  const args = [process.env.GATEWAY_ENTRY || 'gateway.mjs', local, '--mount', 'docs', docs, '--client-roots'];
  const clients = [];
  let child;
  t.after(async () => {
    await Promise.allSettled(clients.map(client => client.close()));
    if (child && child.exitCode === null && child.signalCode === null) {
      const exit = once(child, 'exit');
      child.kill();
      await exit;
    }
    await fs.rm(dir, { recursive: true, force: true });
  });
  async function connect(roots, transport = new StdioClientTransport({ command: process.execPath, args })) {
    const client = new Client({ name: 'roots-test', version: '1' },
      { capabilities: roots ? { roots: { listChanged: true } } : {} });
    clients.push(client);
    if (roots) client.setRequestHandler(ListRootsRequestSchema, async () => ({ roots: await roots() }));
    await client.connect(transport);
    return client;
  }
  async function http() {
    const token = () => randomBytes(32).toString('hex');
    const a = token(), b = token();
    child = spawn(process.execPath, [...args, '--http', '0'], {
      env: { ...process.env, UAMB_TOKENS: [a, b].join(','), UAMB_SCOPES: 'local;docs' }
    });
    const [line] = await once(child.stderr, 'data');
    const origin = line.toString().trim().split(' ')[1];
    const options = key => ({ requestInit: { headers: { Authorization: 'Bearer ' + key } } });
    return [new StreamableHTTPClientTransport(new URL('/mcp', origin), options(a)),
      new SSEClientTransport(new URL('/sse', origin), options(b))];
  }
  return { connect, dir, local, docs, args, http };
}

test('stdio Roots intersection, refresh and direct call revocation', { timeout: 25000 }, async t => {
  const { connect, dir, local, docs, args } = await fixture(t);
  args.push('--browse', '--check-js', '--terminal');
  let selected = [uri(dir), uri(path.join(local, 'child')), { uri: 'file://remote/shared' }];
  const client = await connect(() => selected);
  assert.deepEqual(await names(client), []);
  assert.ok((await read(client, 'local')).isError);
  selected = [{ uri: uri(local).uri + '/' }];
  const changed = Promise.withResolvers();
  client.setNotificationHandler(ToolListChangedNotificationSchema, () => changed.resolve());
  await client.sendRootsListChanged();
  await changed.promise;
  assert.deepEqual(await names(client), ['local_check_js', 'local_file_info', 'local_list_files',
    'local_read_file', 'local_search_files', 'local_terminal']);
  assert.equal((await read(client, 'local')).content[0].text, path.basename(local));
  selected = [uri(docs)];
  assert.ok((await read(client, 'local')).isError);
  assert.ok((await client.callTool({ name: 'local_terminal', arguments: { command: 'pwd' } })).isError);
  assert.equal((await read(client, 'docs')).content[0].text, 'docs');
  selected = [];
  assert.deepEqual(await names(client), []);
  assert.ok((await read(client, 'docs')).isError);
});

test('strict mode fails closed without Roots or on a failed reverse request', { timeout: 25000 }, async t => {
  const { connect, local } = await fixture(t);
  for (const roots of [undefined, () => { throw Error('offline'); }, () => Array(129).fill(uri(local))]) {
    const client = await connect(roots);
    assert.deepEqual(await names(client), []);
    assert.ok((await read(client, 'local')).isError);
    await client.close();
  }
});

test('HTTP and legacy SSE keep Roots within each token grant', { timeout: 25000 }, async t => {
  const { connect, local, docs, http } = await fixture(t);
  const [stream, legacy] = await http();
  let selected = [uri(local), uri(docs)];
  const a = await connect(() => selected, stream);
  const b = await connect(() => [uri(local), uri(docs)], legacy);
  assert.deepEqual(await Promise.all([names(a), names(b)]), [['local_read_file'], ['docs_read_file']]);
  assert.ok((await read(a, 'docs')).isError);
  selected = [uri(docs)];
  assert.ok((await read(a, 'local')).isError);
  assert.equal((await read(b, 'docs')).content[0].text, 'docs');
});

test('late roots reply cannot restore a revoked grant', { timeout: 20000 }, async t => {
  const { connect, local } = await fixture(t);
  const started = Promise.withResolvers();
  const reply = Promise.withResolvers();
  const changed = Promise.withResolvers();
  const client = await connect(() => {
    started.resolve();
    return reply.promise;
  });
  client.setNotificationHandler(ToolListChangedNotificationSchema, () => changed.resolve());
  const pending = read(client, 'local');
  await started.promise;
  await client.sendRootsListChanged();
  await changed.promise;
  reply.resolve([uri(local)]);
  assert.ok((await pending).isError);
});

test('without strict mode a Roots-capable client is not queried', { timeout: 20000 }, async t => {
  const { connect, args, local } = await fixture(t);
  assert.equal(args.pop(), '--client-roots');
  let requests = 0;
  const client = await connect(() => { requests++; return []; });
  assert.deepEqual(await names(client), ['docs_read_file', 'local_read_file']);
  assert.equal((await read(client, 'local')).content[0].text, path.basename(local));
  assert.equal(requests, 0);
});
