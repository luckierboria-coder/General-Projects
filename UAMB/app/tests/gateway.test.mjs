import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

for (const terminal of [false, true]) {
  test('no-key stdio, terminal=' + terminal, { timeout: 20000 }, async t => {
    const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'gateway-'));
    const root = path.join(temp, 'project');
    const client = new Client({ name: 'test', version: '1' });
    t.after(async () => {
      await client.close();
      await fs.rm(temp, { recursive: true, force: true });
    });
    await fs.mkdir(root);
    await fs.writeFile(path.join(root, '你好.txt'), 'round trip');
    await fs.writeFile(path.join(temp, 'secret'), 'forbidden');
    await fs.symlink(temp, path.join(root, 'escape'), 'junction');
    await client.connect(new StdioClientTransport({
      command: process.execPath, args: [process.env.GATEWAY_ENTRY || 'gateway.mjs', root, ...(terminal ? ['--terminal'] : [])],
      env: { FULL_SHELL: 'true', ENABLE_SHELL: 'true', ENABLE_WRITE: 'true' }
    }));
    const names = (await client.listTools()).tools.map(tool => tool.name);
    assert.deepEqual(names.sort(), terminal ? ['local_read_file', 'local_terminal'] : ['local_read_file']);
    const read = file => client.callTool({ name: 'local_read_file', arguments: { path: file } });
    assert.equal((await read('你好.txt')).content[0].text, 'round trip');
    for (const file of ['../secret', 'escape/secret', path.join(temp, 'secret'), 'missing']) {
      assert.equal((await read(file)).isError, true);
    }
    if (terminal) {
      const run = args => client.callTool({ name: 'local_terminal', arguments: args });
      assert.equal((await run({ command: 'pwd' })).content[0].text, await fs.realpath(root));
      assert.equal((await run({ command: 'node_version' })).content[0].text, process.version);
      assert.equal((await run({ command: 'pwd && whoami' })).isError, true);
      assert.equal((await run({ command: 'pwd', args: ['--help'] })).isError, true);
    }
  });
}

test('same tool on two isolated MCP servers', async t => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'multi-'));
  const client = new Client({ name: 'router-test', version: '1' });
  t.after(async () => {
    await client.close();
    await fs.rm(temp, { recursive: true, force: true });
  });
  for (const name of ['local', 'docs']) {
    await fs.mkdir(path.join(temp, name));
    await fs.writeFile(path.join(temp, name, 'same.txt'), name);
  }
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [process.env.GATEWAY_ENTRY || 'gateway.mjs', path.join(temp, 'local'),
      '--mount', 'docs', path.join(temp, 'docs')]
  }));
  assert.deepEqual((await client.listTools()).tools.map(t => t.name).sort(),
    ['docs_read_file', 'local_read_file']);
  const read = (name, file) => client.callTool({ name: name + '_read_file', arguments: { path: file } });
  const results = await Promise.all(['docs', 'local', 'docs'].map(n => read(n, 'same.txt')));
  assert.deepEqual(results.map(r => r.content[0].text), ['docs', 'local', 'docs']);
  assert.equal((await read('docs', '../local/same.txt')).isError, true);
});

test('scoped upstream listing and search paginate without escaping the mount', { timeout: 30000 }, async t => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'uamb-discovery-'));
  const root = path.join(temp, 'project');
  const folder = path.join(root, '资料');
  const client = new Client({ name: 'browse', version: '1' });
  t.after(async () => {
    await client.close();
    await fs.rm(temp, { recursive: true, force: true });
  });
  await fs.mkdir(folder, { recursive: true });
  await fs.writeFile(path.join(temp, 'outside.txt'), 'outside-only');
  await fs.symlink(temp, path.join(root, 'escape'), 'junction');
  for (const file of ['one.txt', 'two.txt', 'three.txt']) {
    await fs.writeFile(path.join(folder, file), 'Needle 内容');
  }
  await client.connect(new StdioClientTransport({
    command: process.execPath, args: [process.env.GATEWAY_ENTRY || 'gateway.mjs', root, '--browse']
  }));
  const invoke = (name, args) => client.callTool({ name: 'local_' + name, arguments: args });
  const page = async (name, args) => {
    const result = await invoke(name, args);
    assert.ok(!result.isError);
    return JSON.parse(result.content[0].text);
  };
  for (const name of ['list_files', 'search_files']) {
    const query = name === 'search_files' ? { query: 'needle' } : {};
    const args = { path: '资料', limit: 2, ...query };
    const first = await page(name, args);
    assert.equal(first.next_offset, 2);
    const second = await page(name, { ...args, offset: first.next_offset });
    assert.equal(second.next_offset, null);
    assert.equal(second.possibly_truncated, false);
    const rows = [...first.results, ...second.results];
    assert.deepEqual(rows.map(row => path.basename(row.path)).sort(), ['one.txt', 'three.txt', 'two.txt']);
    assert.ok(rows.every(row => !path.isAbsolute(row.path)));
    if (query.query) assert.ok(rows.every(row => row.match === 'content' && row.snippet.includes('内容')));
    for (const invalid of [{ path: 'escape' }, { path: '../' }, { path: temp }, { path: 'missing' },
      { path: '资料/one.txt' }, { root: 'other' }, { offset: -1 }, { limit: 101 }]) {
      const result = await invoke(name, { ...args, ...invalid });
      assert.equal(result.isError, true);
      assert.ok(!JSON.stringify(result).includes('outside-only'));
    }
  }
  assert.deepEqual((await page('search_files', { query: 'outside-only' })).results, []);
  assert.equal((await page('search_files', { query: 'ONE.TXT' })).results[0].match, 'filename');
  assert.equal((await invoke('search_files', { query: '  ' })).isError, true);
});

test('metadata, JS parse-only checks and redacted stdio audit', { timeout: 25000 }, async t => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'uamb-check-'));
  const root = path.join(temp, 'root');
  const client = new Client({ name: 'syntax-test', version: '1' });
  t.after(async () => {
    await client.close();
    await fs.rm(temp, { recursive: true, force: true });
  });
  await fs.mkdir(root);
  const marker = path.join(temp, 'must-not-exist');
  await fs.writeFile(path.join(root, 'private.cjs'),
    "require('node:fs').writeFileSync(" + JSON.stringify(marker) + ", 'executed')");
  await fs.writeFile(path.join(root, 'broken.js'), 'export const PRIVATE_SOURCE = ;');
  await fs.writeFile(path.join(root, 'big.js'), Buffer.alloc(512001, 65));
  await fs.symlink(temp, path.join(root, 'escape'), 'junction');
  const transport = new StdioClientTransport({
    command: process.execPath, stderr: 'pipe',
    args: [process.env.GATEWAY_ENTRY || 'gateway.mjs', root, '--browse', '--check-js', '--audit']
  });
  let stderr = '';
  transport.stderr.on('data', chunk => stderr += chunk.toString());
  const events = [];
  const { LoggingMessageNotificationSchema } = await import('@modelcontextprotocol/sdk/types.js');
  client.setNotificationHandler(LoggingMessageNotificationSchema, event => events.push(event.params));
  await client.connect(transport);
  const call = (name, file, more = {}) => client.callTool({ name, arguments: { path: file, ...more } });
  const info = JSON.parse((await call('local_file_info', 'private.cjs')).content[0].text);
  assert.equal(info.type, 'file');
  assert.equal(info.path, 'private.cjs');
  assert.ok(!('root' in info));
  assert.equal(JSON.parse((await call('local_file_info', '.')).content[0].text).type, 'directory');
  assert.deepEqual(events, []);
  await client.setLoggingLevel('info');
  const syntax = file => call('local_check_js', file);
  assert.deepEqual(JSON.parse((await syntax('private.cjs')).content[0].text), { valid: true, mode: 'commonjs' });
  await assert.rejects(fs.stat(marker), { code: 'ENOENT' });
  const broken = await syntax('broken.js');
  assert.equal(JSON.parse(broken.content[0].text).valid, false);
  assert.ok(!JSON.stringify(broken).includes('PRIVATE_SOURCE'));
  for (const file of ['big.js', '.', 'escape/out.js', '../outside.js', 'wrong.txt']) {
    assert.equal((await syntax(file)).isError, true);
  }
  assert.equal((await call('local_file_info', 'escape')).isError, true);
  assert.equal((await call('local_check_js', 'private.cjs', { args: ['--eval'] })).isError, true);
  assert.equal((await call('PRIVATE_TOOL', 'private.cjs')).isError, true);
  await client.ping();
  await client.close();
  assert.ok(events.some(e => e.level === 'info' && e.data.operation === 'check_js'));
  assert.ok(events.some(e => e.level === 'warning' && e.data.operation === 'unknown'));
  const records = stderr.trim().split('\n').map(line => JSON.parse(line));
  assert.equal(records.length, 12);
  for (const row of records) assert.deepEqual(Object.keys(row).sort(), ['at', 'operation', 'outcome']);
  assert.doesNotMatch(stderr + JSON.stringify(events), /private|PRIVATE|broken|escape|outside|--eval/);
});
