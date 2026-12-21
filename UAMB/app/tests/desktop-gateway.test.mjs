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
