import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { desktopGateway } from '../src/desktop-gateway.js';

test('desktop gateway isolates sessions, closes listeners and rotates grants', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'UAMB desktop '));
  await fs.writeFile(path.join(root, 'example.txt'), 'desktop test');
  let copied = '';
  const events = [];
  const gateway = desktopGateway({
    runtime: () => process.execPath,
    entry: path.resolve(process.env.GATEWAY_ENTRY || 'gateway.mjs'),
    clipboard: { writeText: text => copied = text, readText: () => copied, clear: () => copied = '' },
    changed: state => events.push(state)
  });
  t.after(async () => {
    await gateway.stop();
    await fs.rm(root, { recursive: true, force: true });
  });
  assert.throws(() => gateway.copy());
  await assert.rejects(gateway.start(path.join(root, 'missing')));
  let previous;
  for (const terminal of [false, true]) {
    const { url } = await gateway.start(root, terminal);
    assert.throws(() => gateway.start(root));
    assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/mcp$/);
    gateway.copy();
    assert.match(copied, /^[a-f0-9]{64}$/);
    assert.ok(!JSON.stringify(events).includes(copied));
    const headers = previous ? { Authorization: 'Bearer ' + previous } : {};
    assert.equal((await fetch(url, { headers })).status, 401);
    previous = copied;
    const client = new Client({ name: 'desktop-test', version: '1' });
    try {
      await client.connect(new StreamableHTTPClientTransport(new URL(url), {
        requestInit: { headers: { Authorization: 'Bearer ' + copied } }
      }));
      const names = (await client.listTools()).tools.map(tool => tool.name);
      assert.equal(names.includes('local_terminal'), terminal);
      const result = await client.callTool({ name: 'local_read_file', arguments: { path: 'example.txt' } });
      assert.equal(result.content[0].text, 'desktop test');
      if (terminal) {
        const pwd = await client.callTool({ name: 'local_terminal', arguments: { command: 'pwd' } });
        assert.equal(await fs.realpath(pwd.content[0].text), await fs.realpath(root));
        copied = 'unrelated';
      }
    } finally { await client.close(); }
    await gateway.stop();
    assert.equal(copied, terminal ? 'unrelated' : '');
    assert.equal(gateway.state().status, 'stopped');
    await assert.rejects(fetch(url));
  }
});

test('desktop sharing requires a separate tools-only confirmation and rejects mixed grants', async () => {
  const { selectToolShare } = await import('../src/tool-sharing.js');
  const peers = [{ name: 'demo', tools: ['echo'], catalog: [] }];
  const options = {
    choose: async () => 'registry',
    review: async () => ({ status: 'review', digest: 'pin', peers }),
    confirm: async () => false
  };
  assert.equal(await selectToolShare(options), undefined);
  options.confirm = async () => true;
  assert.deepEqual(await selectToolShare(options), { file: 'registry', digest: 'pin', tools: ['@demo.echo'] });
  for (const grant of [{ mount: 'local' }, { sampling: true }, { form: true }, { catalog: [{}] },
    { tools: Array(13).fill('test') }]) {
    const invalid = { ...peers[0], ...grant };
    await assert.rejects(selectToolShare({ ...options, review: async () => ({ status: 'review', peers: [invalid] }) }));
  }
});

test('tool-only token excludes built-ins, rotates and rejects changes after confirmation', async t => {
  const { createHash } = await import('node:crypto');
  const digest = data => createHash('sha256').update(data).digest('hex');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'desktop peer '));
  const file = path.join(dir, 'registry.json');
  const entry = path.join(dir, 'test.mjs');
  await fs.copyFile('tests/fixtures/approved.mjs', entry);
  const data = JSON.stringify([{ name: 'demo', entry, tools: ['echo'], sha256: digest(await fs.readFile(entry)) }]);
  await fs.writeFile(file, data);
  const grant = { file, digest: digest(data), tools: ['@demo.echo'] };
  let copied = '';
  const gateway = desktopGateway({
    runtime: () => process.execPath, entry: path.resolve(process.env.GATEWAY_ENTRY || 'gateway.mjs'),
    clipboard: { writeText: text => copied = text, readText: () => copied, clear: () => copied = '' },
    changed() {}
  });
  t.after(async () => { await gateway.stop(); await fs.rm(dir, { recursive: true, force: true }); });
  await fs.appendFile(file, ' ');
  await assert.rejects(gateway.shareTools(grant));
  await fs.writeFile(file, data);
  const { url } = await gateway.shareTools(grant);
  gateway.copy();
  const token = copied;
  assert.equal(gateway.state().root, undefined);
  assert(!JSON.stringify(gateway.state()).includes(token));
  const client = new Client({ name: 'desktop-remote', version: '1' });
  try {
    await client.connect(new StreamableHTTPClientTransport(new URL(url), {
      requestInit: { headers: { Authorization: 'Bearer ' + token } }
    }));
    assert.deepEqual((await client.listTools()).tools.map(t => t.name), ['ext_demo__echo']);
    const call = name => client.callTool({ name, arguments: { text: 'desktop' } });
    assert.equal(JSON.parse((await call('ext_demo__echo')).content[0].text).text, 'desktop');
    for (const name of ['ext_demo__private', 'local_read_file', 'local_terminal']) {
      assert.equal((await call(name)).isError, true);
    }
    await gateway.stop();
    assert.equal(copied, '');
    await assert.rejects(client.listTools());
  } finally { await client.close(); }
  const next = await gateway.shareTools(grant);
  assert.equal((await fetch(next.url, { headers: { Authorization: 'Bearer ' + token } })).status, 401);
  await gateway.stop();
  await fs.appendFile(entry, ' ');
  await assert.rejects(gateway.shareTools(grant));
});

test('a crashed tool is not replayed and stopping retires an in-flight worker', { timeout: 30000 }, async t => {
  const { createHash } = await import('node:crypto');
  const { createServer } = await import('node:net');
  const { once } = await import('node:events');
  const { createInterface } = await import('node:readline');
  const digest = data => createHash('sha256').update(data).digest('hex');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'uamb recovery '));
  const starts = [], calls = [];
  const held = Promise.withResolvers();
  const observer = createServer(socket => {
    createInterface({ input: socket }).on('line', line => {
      if (line.startsWith('start ')) starts.push(Number(line.slice(6)));
      else calls.push(line);
      if (line === 'hold') held.resolve();
    });
  });
  observer.listen(0, '127.0.0.1');
  await once(observer, 'listening');
  let token;
  const gateway = desktopGateway({
    runtime: () => process.execPath, entry: path.resolve(process.env.GATEWAY_ENTRY || 'gateway.mjs'),
    clipboard: { writeText: text => token = text, readText: () => token, clear: () => token = '' },
    changed() {}
  });
  const client = new Client({ name: 'recovery-test', version: '1' });
  t.after(async () => {
    await gateway.stop();
    await client.close();
    observer.close();
    await fs.rm(dir, { recursive: true, force: true });
  });
  const entry = path.join(dir, 'peer.mjs');
  await fs.copyFile('tests/fixtures/interrupted.mjs', entry);
  const data = JSON.stringify([{ name: 'demo', entry, sha256: digest(await fs.readFile(entry)),
    args: [String(observer.address().port)], tools: ['work'] }]);
  const file = path.join(dir, 'registry.json');
  await fs.writeFile(file, data);
  const { url } = await gateway.shareTools({ file, digest: digest(data), tools: ['@demo.work'] });
  gateway.copy();
  await client.connect(new StreamableHTTPClientTransport(new URL(url), {
    requestInit: { headers: { Authorization: 'Bearer ' + token } }
  }));
  const call = step => client.callTool({ name: 'ext_demo__work', arguments: { step } });
  assert.equal((await call('crash')).isError, true);
  assert.equal((await call('next')).content[0].text, 'next');
  const pending = call('hold').catch(() => null);
  await held.promise;
  await gateway.stop();
  const stopped = await pending;
  assert.equal(stopped?.isError, true);
  assert.match(stopped.content[0].text, /Outcome unknown/);
  assert.equal(token, '');
  assert.deepEqual(calls, ['crash', 'next', 'hold']);
  assert.equal(starts.length, 2);
  assert.throws(() => process.kill(starts[1], 0), { code: 'ESRCH' });
});
