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
