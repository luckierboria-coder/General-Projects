import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { listen, credentials } from '../loopback.mjs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { SSEClientTransport } from '@modelcontextprotocol/sdk/client/sse.js';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const secret = () => randomBytes(32).toString('hex');
test('deny before creating sessions', async t => {
  assert.throws(() => credentials());
  assert.throws(() => credentials('weak'));
  const key = secret();
  let created = 0;
  const listener = await listen(0, credentials(key), () => { created++; });
  t.after(() => listener.close());
  const url = 'http://127.0.0.1:' + listener.port;
  for (const route of ['/mcp', '/sse', '/messages?sessionId=abc']) {
    assert.equal((await fetch(url + route)).status, 401);
    assert.equal((await fetch(url + route, { headers: { authorization: 'Bearer ' + secret() } })).status, 401);
    assert.equal((await fetch(url + route, { headers: { authorization: 'Bearer ' + key, origin: 'https://example.org' } })).status, 403);
  }
  assert.equal(created, 0);
});


test('live authenticated HTTP and legacy SSE sessions', { timeout: 25000 }, async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'http-test-'));
  for (const name of ['local', 'docs']) {
    await fs.mkdir(path.join(dir, name));
    await fs.writeFile(path.join(dir, name, 'test.txt'), name);
  }
  const a = secret(), b = secret();
  const child = spawn(process.execPath, [process.env.GATEWAY_ENTRY || 'gateway.mjs', path.join(dir, 'local'), '--check-js', '--browse', '--mount', 'docs', path.join(dir, 'docs'), '--http', '0'],
    { env: { ...process.env, UAMB_TOKENS: a + ',' + b, UAMB_SCOPES: 'local,@browse:local,@check-js;docs' } });
  const clients = [];
  t.after(async () => {
    await Promise.allSettled(clients.map(c => c.close()));
    if (child.exitCode === null && child.signalCode === null) {
      const exit = once(child, 'exit');
      child.kill();
      await exit;
    }
    await fs.rm(dir, { recursive: true, force: true });
  });
  const [line] = await once(child.stderr, 'data');
  assert.match(line.toString(), /^UAMB http:\/\/127\.0\.0\.1:\d+/);
  const url = line.toString().trim().split(' ')[1];
  const headers = key => ({ Authorization: 'Bearer ' + key });
  let legacyURL;
  async function connect(key, legacy = false) {
    const requestInit = { headers: headers(key) };
    const transport = legacy ? new SSEClientTransport(new URL(url + '/sse'), {
      requestInit,
      fetch: (input, options) => {
        if (String(input).includes('/messages')) legacyURL = String(input);
        return fetch(input, options);
      }
    }) : new StreamableHTTPClientTransport(new URL(url + '/mcp'), { requestInit });
    const client = new Client({ name: 'http-test', version: '1' });
    clients.push(client);
    await client.connect(transport);
    const root = key === a ? 'local' : 'docs';
    const tool = root + '_read_file';
    assert.deepEqual((await client.listTools()).tools.map(item => item.name).sort(),
      key === a ? ['local_check_js', 'local_file_info', 'local_list_files', 'local_read_file', 'local_search_files'] : [tool]);
    if (key === b) {
      const refused = await client.callTool({ name: 'local_check_js', arguments: { path: 'a.js' } });
      assert.equal(refused.isError, true);
    }
    const list = await client.callTool({ name: root + '_list_files', arguments: {} });
    if (key === a) assert.equal(JSON.parse(list.content[0].text).results[0].path, 'test.txt');
    else assert.equal(list.isError, true);
    const other = key === a ? 'docs' : 'local';
    assert.equal((await client.callTool({ name: other + '_search_files', arguments: { query: 'test' } })).isError, true);
    const read = name => client.callTool({ name, arguments: { path: 'test.txt' } });
    assert.equal((await read(tool)).content[0].text, root);
    assert.equal((await read(key === a ? 'docs_read_file' : 'local_read_file')).isError, true);
    return transport;
  }
  const first = await connect(a);
  const second = await connect(b);
  const { LoggingMessageNotificationSchema } = await import('@modelcontextprotocol/sdk/types.js');
  const logs = [[], []];
  clients.forEach((client, i) => client.setNotificationHandler(LoggingMessageNotificationSchema,
    notification => logs[i].push(notification.params.level)));
  await clients[0].setLoggingLevel('info');
  await clients[1].setLoggingLevel('warning');
  for (const [i, client] of clients.entries()) {
    const name = i === 0 ? 'local_read_file' : 'docs_read_file';
    await client.callTool({ name, arguments: { path: 'test.txt' } });
    await client.callTool({ name, arguments: { path: '../secret' } });
    await client.ping();
  }
  assert.deepEqual(logs, [['info', 'warning'], ['warning']]);
  assert.notEqual(first.sessionId, second.sessionId);
  const remove = (key, id) => fetch(url + '/mcp', {
    method: 'DELETE', headers: { ...headers(key), 'mcp-session-id': id }
  });
  const id = first.sessionId;
  assert.equal((await remove(b, id)).status, 404);
  await clients[0].ping();
  await first.terminateSession();
  assert.equal((await remove(a, id)).status, 404);
  await clients[1].ping();
  await connect(a, true);
  assert.ok(legacyURL);
  const response = await fetch(legacyURL, {
    method: 'POST', headers: { ...headers(b), 'content-type': 'application/json' }, body: '{}'
  });
  assert.equal(response.status, 404);
});
