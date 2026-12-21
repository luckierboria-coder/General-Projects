// Supply a reviewed registry with only a pinned "file" grant on the official read-only server.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const client = new Client({ name: 'file-check', version: '1' });
const root = await fs.mkdtemp(path.join(os.tmpdir(), 'empty-root-'));
try {
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [process.env.GATEWAY_ENTRY || 'gateway.mjs', root, '--registry', process.argv[2]],
    env: { UAMB_REGISTRY_SHA256: process.env.UAMB_REGISTRY_SHA256 }
  }));
  const uri = 'uamb://files/file/report';
  assert.deepEqual((await client.listResources()).resources.map(r => r.uri), [uri]);
  assert.deepEqual((await client.listResourceTemplates()).resourceTemplates, []);
  const { contents } = await client.readResource({ uri });
  assert.equal(contents[0].uri, uri);
  assert.equal(contents[0].text.trim(), 'real-read');
  await assert.rejects(client.readResource({ uri: 'uamb://files/file/other' }));
  await assert.rejects(client.readResource({ uri: process.argv[3] }));
  console.log('Verified single-file grant and rejected sibling reads');
} finally {
  await client.close();
  await fs.rm(root, { recursive: true, force: true });
}
