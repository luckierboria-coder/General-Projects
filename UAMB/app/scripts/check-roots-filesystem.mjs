// Test a locally reviewed @modelcontextprotocol/server-filesystem install.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { ListRootsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const hash = data => createHash('sha256').update(data).digest('hex');
const entry = await fs.realpath(process.argv[2]);
assert.equal(hash(await fs.readFile(entry)), process.argv[3], 'Review the entry digest first');
const dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'uamb-real-')));
const root = path.join(dir, 'project');
const client = new Client({ name: 'roots-review', version: '1' }, { capabilities: { roots: { listChanged: true } } });
try {
  await fs.mkdir(root);
  const target = path.join(root, 'file.txt');
  await fs.writeFile(target, 'real-read');
  const file = path.join(dir, 'registry.json');
  const data = JSON.stringify([{ name: 'files', entry, sha256: process.argv[3], args: ['--read-only'],
    tools: ['read_text_file'], root: { mount: 'local', path: root } }]);
  await fs.writeFile(file, data);
  let roots = [{ uri: pathToFileURL(root).href }];
  client.setRequestHandler(ListRootsRequestSchema, () => ({ roots }));
  await client.connect(new StdioClientTransport({ command: process.execPath,
    args: [process.env.GATEWAY_ENTRY || 'gateway.mjs', root, '--registry', file, '--client-roots'],
    env: { UAMB_REGISTRY_SHA256: hash(data) } }));
  const name = 'ext_files__read_text_file';
  assert.ok((await client.listTools()).tools.some(tool => tool.name === name));
  const read = () => client.callTool({ name, arguments: { path: target } });
  assert.equal((await read()).content[0].text.trim(), 'real-read');
  roots = [];
  await client.sendRootsListChanged();
  assert.ok((await read()).isError);
  console.log('Official filesystem read and withdrawal passed');
} finally {
  await client.close();
  await fs.rm(dir, { recursive: true, force: true });
}
