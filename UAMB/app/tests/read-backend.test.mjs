import test from 'node:test';
import assert from 'node:assert/strict';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { ReadBackend } from '../read-backend.mjs';

const info = { name: 'fixture', version: '1' };
function fixture(t, setup) {
  const servers = [];
  const backend = new ReadBackend(info, () => {
    const [client, endpoint] = InMemoryTransport.createLinkedPair();
    const server = new McpServer(info);
    servers.push(server);
    setup(server);
    server.connect(endpoint);
    return client;
  });
  t.after(() => backend.close());
  return { backend, servers };
}
const schema = { inputSchema: { path: z.string(), root: z.literal('project') } };

test('reject missing capability and missing tool', async t => {
  await assert.rejects(fixture(t, () => {}).backend.connect(), /tools capability/);
  const { backend } = fixture(t, s => s.registerTool('other', schema, () => ({ content: [] })));
  await assert.rejects(backend.connect(), /lacks read_file/);
});

test('one reconnect for concurrent requests after disconnect', async t => {
  const { backend, servers } = fixture(t, s => s.registerTool('read_file', schema,
    ({ path }) => ({ content: [{ type: 'text', text: path }] })));
  await backend.connect();
  await servers[0].close();
  const results = await Promise.all(['a', 'b'].map(p => backend.read(p, new AbortController().signal)));
  assert.equal(servers.length, 2);
  assert.deepEqual(results.map(r => r.content[0].text), ['a', 'b']);
});

test('cancel reaches downstream handler', { timeout: 5000 }, async t => {
  const started = Promise.withResolvers();
  const stopped = Promise.withResolvers();
  const { backend } = fixture(t, s => s.registerTool('read_file', schema, async (_, { signal }) => {
    signal.addEventListener('abort', () => stopped.resolve(), { once: true });
    started.resolve();
    await stopped.promise;
    return { content: [] };
  }));
  const controller = new AbortController();
  const call = backend.read('a', controller.signal);
  await started.promise;
  controller.abort();
  await assert.rejects(call);
  await stopped.promise;
});
