import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { loadRegistry, Plugin } from '../registry.mjs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
async function fixture() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'uamb-plugin-'));
  await fs.mkdir(path.join(dir, 'package'));
  const entry = path.join(dir, 'package', 'test.mjs');
  await fs.copyFile('tests/fixtures/approved.mjs', entry);
  const file = path.join(dir, 'registry.json');
  const item = { name: 'demo', entry, args: [file], sha256: hash(await fs.readFile(entry)), tools: ['echo'] };
  const data = JSON.stringify([item]);
  await fs.writeFile(file, data);
  return { dir, file, item, approval: hash(data) };
}

test('registry rejects absent approval, changed config and changed entry', async t => {
  const { dir, file, item, approval } = await fixture();
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await assert.rejects(loadRegistry(file), /required/);
  const [verified] = await loadRegistry(file, approval);
  await fs.appendFile(file, ' ');
  await assert.rejects(loadRegistry(file, approval), /mismatch/);
  await fs.appendFile(item.entry, ' ');
  await assert.rejects(new Plugin(verified, {}).ready(), /Unapproved/);
});

test('external tools are scoped, isolated by session and limited to package reads', { timeout: 25000 }, async t => {
  const { file, approval, dir } = await fixture();
  const keys = [randomBytes(32).toString('hex'), randomBytes(32).toString('hex')];
  const root = path.join(dir, 'project');
  await fs.mkdir(root);
  const child = spawn(process.execPath, [process.env.GATEWAY_ENTRY || 'gateway.mjs', root, '--http', '0', '--registry', file],
    { env: { ...process.env, UAMB_TOKENS: keys.join(','), UAMB_SCOPES: 'local;@demo.echo', UAMB_REGISTRY_SHA256: approval } });
  const clients = [];
  t.after(async () => {
    await Promise.allSettled(clients.map(async ([client, transport]) => {
      try { await transport.terminateSession(); } finally { await client.close(); }
    }));
    if (child.exitCode === null && child.signalCode === null) {
      const exit = once(child, 'exit');
      child.kill();
      await exit;
    }
    // Windows keeps the package directory locked while a worker uses it as cwd.
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });
  const [line] = await once(child.stderr, 'data');
  const url = new URL(line.toString().trim().split(' ')[1] + '/mcp');
  async function connect(key) {
    const client = new Client({ name: 'test', version: '1' });
    const transport = new StreamableHTTPClientTransport(url, {
      requestInit: { headers: { Authorization: 'Bearer ' + key } }
    });
    clients.push([client, transport]);
    await client.connect(transport);
    return client;
  }
  const call = (client, name = 'ext_demo__echo') => client.callTool({ name, arguments: { text: 'hello' } });
  const basic = await connect(keys[0]);
  assert.deepEqual((await basic.listTools()).tools.map(t => t.name), ['local_read_file']);
  assert.equal((await call(basic)).isError, true);
  const ids = new Set();
  for (let i = 0; i < 2; i++) {
    const client = await connect(keys[1]);
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map(t => t.name), ['ext_demo__echo']);
    assert.equal(tools[0].inputSchema.properties.text.type, 'string');
    assert.equal((await call(client, 'ext_demo__private')).isError, true);
    const invalid = await client.callTool({ name: 'ext_demo__echo', arguments: { text: 42 } });
    assert.equal(invalid.isError, true);
    const result = JSON.parse((await call(client)).content[0].text);
    assert.equal(result.text, 'hello');
    assert.equal(result.leaked, false);
    assert.equal(result.blocked, true);
    ids.add(result.pid);
  }
  assert.equal(ids.size, 2);
  const [pid] = ids;
  await clients[1][1].terminateSession();
  function running() {
    try { process.kill(pid, 0); return true; }
    catch (error) { if (error.code !== 'ESRCH') throw error; return false; }
  }
  for (let i = 0; i < 100 && running(); i++) {
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  assert.equal(running(), false);
  await clients[2][0].ping();
});

test('desktop check isolates failures, skips Roots and rechecks approval on refresh', async t => {
  const { dir, file, item } = await fixture();
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const dead = path.join(dir, 'package', 'dead.mjs');
  await fs.writeFile(dead, 'process.exit(1)');
  const data = JSON.stringify([
    item, { ...item, name: 'absent', tools: ['absent'] },
    { ...item, name: 'down', entry: dead, sha256: hash(await fs.readFile(dead)) },
    { ...item, name: 'strict', root: { mount: 'demo', path: dir } }
  ]);
  await fs.writeFile(file, data);
  const check = async approval => {
    const child = spawn(process.execPath, ['src/peer-health.mjs'], {
      env: { ...process.env, UAMB_REGISTRY_PATH: file, UAMB_REGISTRY_SHA256: approval }
    });
    let output = '';
    child.stdout.on('data', chunk => { output += chunk; });
    const [code] = await once(child, 'close');
    assert.equal(code, 0);
    return JSON.parse(output);
  };
  assert.deepEqual(await check(''), { status: 'unset' });
  assert.deepEqual(await check(hash(data)), { status: 'checked', peers: [
    { name: 'demo', status: 'ready' }, { name: 'absent', status: 'missing' },
    { name: 'down', status: 'offline' }, { name: 'strict', status: 'roots' }
  ] });
  await fs.appendFile(item.entry, '\n');
  assert.deepEqual(await check(hash(data)), { status: 'invalid' });
});

test('desktop review omits arguments and refuses altered entry, bad JSON or missing file', async t => {
  const { dir, file, item } = await fixture();
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  async function inspect() {
    const child = spawn(process.execPath, ['src/peer-review.mjs'], {
      env: { ...process.env, UAMB_REGISTRY_PATH: file }
    });
    let output = '';
    child.stdout.on('data', chunk => { output += chunk; });
    const [code] = await once(child, 'close');
    assert.equal(code, 0);
    assert(!output.includes('registry.json'));
    assert(!output.includes('test.mjs'));
    return JSON.parse(output);
  }
  const review = await inspect();
  assert.equal(review.status, 'review');
  assert.equal(review.peers[0].argumentCount, 1);
  assert.deepEqual(review.peers[0].tools, ['echo']);
  await fs.appendFile(item.entry, ' ');
  assert.equal((await inspect()).status, 'entry');
  await fs.writeFile(file, '{');
  assert.equal((await inspect()).status, 'malformed');
  await fs.unlink(file);
  assert.equal((await inspect()).status, 'unreadable');
});

test('approval serializes native prompts and never reuses a cancelled snapshot', async () => {
  const { peerApproval } = await import('../src/peer-approval.js');
  const pending = Promise.withResolvers();
  const control = peerApproval({
    file: 'current', pin: 'old', choose: async () => 'candidate',
    run: async (mode, file, pin) => mode === 'review'
      ? { status: 'review', digest: 'new' } : { file, pin },
    confirm: () => pending.promise
  });
  await control('choose');
  const prompt = control('approve');
  assert.equal((await control('approve')).status, 'busy');
  pending.resolve(false);
  assert.equal((await prompt).status, 'cancelled');
  assert.equal((await control('approve')).status, 'stale');
  assert.deepEqual(await control('health'), { file: 'current', pin: 'old' });
  await control('review');
  await control('revoke');
  assert.equal((await control('approve')).status, 'stale');
  assert.equal((await control('health')).status, 'unset');
});
