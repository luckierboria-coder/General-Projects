import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { z } from 'zod';
import { resolveInside } from './bundled/local-mcp/security.js';

const [, , directory, option, ...extra] = process.argv;
if (!directory || !path.isAbsolute(directory) || extra.length ||
    (option !== undefined && option !== '--terminal')) {
  throw Error('Usage: node gateway.mjs <absolute-workspace-directory> [--terminal]');
}
const root = await fs.realpath(directory);
if (path.parse(root).root === root || !(await fs.stat(root)).isDirectory()) {
  throw Error('Choose a project directory below the volume root');
}
const info = { name: 'uamb', version: '0.1.0' };
const server = new McpServer(info);
const local = new Client(info);
const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'uamb-'));
const config = path.join(temp, 'folders.json');
const text = value => ({ content: [{ type: 'text', text: value }] });
const denied = () => ({ ...text('Operation unavailable or denied'), isError: true });
let closing;
function close() {
  return closing ??= (async () => {
    await local.close();
    await fs.rm(temp, { recursive: true, force: true });
  })();
}
try {
  await fs.writeFile(config, JSON.stringify({ roots: { project: { path: root, mode: 'read-only' } } }), { mode: 0o600 });
  const worker = fileURLToPath(new URL('./bundled/local-mcp/server.js', import.meta.url));
  await local.connect(new StdioClientTransport({
    command: process.execPath, args: [worker], env: { LOCAL_FOLDER_MCP_CONFIG: config }
  }));
  if (!(await local.listTools()).tools.some(tool => tool.name === 'read_file')) {
    throw Error('Missing upstream read_file');
  }
  server.registerTool('local_read_file', {
    description: '读取项目文本文件 / Read a UTF-8 project file (max 512000 bytes)',
    inputSchema: z.strictObject({ path: z.string().min(1).max(4096) })
  }, async ({ path: name }, { signal }) => {
    try {
      if (path.isAbsolute(name) || name.includes(':') || name.includes('\0')) return denied();
      const { target } = await resolveInside(root, name);
      const result = await local.callTool({
        name: 'read_file', arguments: { root: 'project', path: path.relative(root, target) }
      }, undefined, { signal, timeout: 10000 });
      return result.isError ? denied() : result;
    } catch { return denied(); }
  });
  if (option === '--terminal') {
    const commands = { node_version: ['--version'], pwd: ['-p', 'process.cwd()'] };
    server.registerTool('local_terminal', {
      description: '运行固定诊断命令 / Run a fixed diagnostic command without a shell',
      inputSchema: z.strictObject({ command: z.enum(['node_version', 'pwd']) })
    }, async ({ command }, { signal }) => {
      try {
        const { stdout } = await promisify(execFile)(process.execPath, commands[command], {
          cwd: root, env: {}, shell: false, windowsHide: true, timeout: 5000, maxBuffer: 8192, signal
        });
        return text(stdout.trimEnd());
      } catch { return denied(); }
    });
  }
  server.server.onclose = close;
  for (const event of ['SIGTERM', 'SIGINT']) process.once(event, () => server.close());
  await server.connect(new StdioServerTransport());
} catch (error) {
  await close();
  throw error;
}
