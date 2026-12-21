// Run only after verifying the official package and preparing the disposable test directory.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import assert from 'node:assert/strict';
import path from 'node:path';

const [registry, target] = process.argv.slice(2);
assert.ok(path.isAbsolute(registry) && path.isAbsolute(target));
const client = new Client({ name: 'filesystem-check', version: '1' });
try {
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [process.env.GATEWAY_ENTRY || 'gateway.mjs', path.dirname(target), '--registry', registry],
    env: { UAMB_REGISTRY_SHA256: process.env.UAMB_REGISTRY_SHA256 }
  }));
  const name = 'ext_files__read_text_file';
  assert.deepEqual((await client.listTools()).tools.map(t => t.name).sort(), [name, 'local_read_file']);
  const result = await client.callTool({ name, arguments: { path: target } });
  assert.equal(result.content[0].text.trim(), 'real-read');
  console.log('Verified external read_text_file');
} finally { await client.close(); }
