import { registerCheck } from './check-js.mjs';
import { catalogGrant } from './catalog.mjs';
import { credentials, listen } from './loopback.mjs';
import { ReadBackend } from './read-backend.mjs';
import { OrderedStdioClientTransport } from './progress.mjs';
import { toolServer } from './tool-server.mjs';
import { loadRegistry, validateRootBindings } from './registry.mjs';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { z } from 'zod';
import { relativeTarget, registerDiscovery } from './discovery.mjs';

const [directory, ...args] = process.argv.slice(2);
const mounts = new Map();
let terminal = false;
let browse = false;
let checkJS = false;
let audit = false;
let sampling = false;
let requireRoots = false;
let port, keys, registry;
async function mount(name, folder) {
  if (!/^[a-z][a-z0-9_]{0,23}$/.test(name || '') || mounts.has(name) ||
      mounts.size >= 8 || !folder || !path.isAbsolute(folder)) {
    throw Error('Expected a unique namespace and an absolute project path (max 8 roots)');
  }
  const real = await fs.realpath(folder);
  if (path.parse(real).root === real || !(await fs.stat(real)).isDirectory()) {
    throw Error('Choose a project directory below the volume root');
  }
  mounts.set(name, real);
}
await mount('local', directory);
while (args.length) {
  const flag = args.shift();
  if (flag === '--terminal' && !terminal) terminal = true;
  else if (flag === '--check-js' && !checkJS) checkJS = true;
  else if (flag === '--client-roots' && !requireRoots) requireRoots = true;
  else if (flag === '--sampling' && !sampling) sampling = true;
  else if (flag === '--audit' && !audit) audit = true;
  else if (flag === '--browse' && !browse) browse = true;
  else if (flag === '--mount') await mount(args.shift(), args.shift());
  else if (flag === '--registry' && !registry) {
    registry = await loadRegistry(args.shift(), process.env.UAMB_REGISTRY_SHA256);
  } else if (flag === '--http' && port === undefined) {
    const value = args.shift();
    if (!/^[0-9]{1,5}$/.test(value) || Number(value) > 65535) throw Error('Invalid port');
    port = Number(value);
    keys = credentials(process.env.UAMB_TOKENS);
  } else throw Error('Invalid gateway arguments');
}
validateRootBindings(registry ?? [], requireRoots ? mounts : undefined);
const root = mounts.get('local');
const info = { name: 'uamb', version: '0.14.0' };
// Multiple credentials require explicit grants. One credential defaults to CLI grants.
delete process.env.UAMB_REGISTRY_SHA256;
registry ??= [];
const external = registry.flatMap(item => [
  ...(sampling && item.sampling ? ['@sampling:' + item.name] : []),
  ...item.tools.map(name => '@' + item.name + '.' + name),
  ...item.catalog.map(entry => catalogGrant(item.name, entry))
]);
const discovery = browse ? Array.from(mounts.keys(), name => '@browse:' + name) : [];
const grants = [...mounts.keys(), ...discovery, ...external, ...(checkJS ? ['@check-js'] : []), ...(terminal ? ['@terminal'] : [])];
let scopes;
if (keys) {
  const raw = process.env.UAMB_SCOPES;
  if (!raw && (keys.length > 1 || external.length)) throw Error('Explicit UAMB_SCOPES required');
  scopes = raw === undefined ? [grants] : raw.split(';').map(group => group.split(','));
  if (scopes.length !== keys.length || scopes.some(group => group.some(name => !grants.includes(name) ||
      (name === '@check-js' && !group.includes('local')) ||
      (discovery.includes(name) && !group.includes(name.slice('@browse:'.length)))))) {
    throw Error('Invalid UAMB_SCOPES');
  }
}
delete process.env.UAMB_TOKENS;
delete process.env.UAMB_SCOPES;
const backends = new Map();
const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'uamb-'));

const text = value => ({ content: [{ type: 'text', text: value }] });
const denied = () => ({ ...text('Operation unavailable or denied'), isError: true });
let closing;
function close() {
  return closing ??= (async () => {
    await Promise.allSettled([...backends.values()].map(backend => backend.close()));
    await fs.rm(temp, { recursive: true, force: true });
  })();
}
try {
  const worker = fileURLToPath(new URL('./bundled/local-mcp/server.js', import.meta.url));
  for (const [namespace, base] of mounts) {
    const config = path.join(temp, 'root-' + namespace + '.json');
    const roots = { project: { path: base, mode: 'read-only' } };
    await fs.writeFile(config, JSON.stringify({ roots }), { mode: 0o600 });
    const backend = new ReadBackend(info, () => new OrderedStdioClientTransport({
      command: process.execPath, args: [worker], env: { LOCAL_FOLDER_MCP_CONFIG: config }
    }));
    backends.set(namespace, backend);
    await backend.connect();
  }
  if (port !== undefined) {
    const listener = await listen(port, keys, owner => createServer(scopes[owner]));
    console.error('UAMB http://127.0.0.1:' + listener.port);
    async function shutdown() {
      await listener.close();
      await close();
      if (process.connected) process.disconnect();
    }
    for (const event of ['SIGTERM', 'SIGINT']) process.once(event, shutdown);
    if (process.send) {
      process.once('disconnect', shutdown);
      if (process.connected) process.send(listener.port, error => { if (error) shutdown(); });
      else await shutdown();
    }
  } else {
    const server = createServer();
    const stopPlugins = server.server.onclose;
    server.server.onclose = () => Promise.allSettled([stopPlugins(), close()]);
    for (const event of ['SIGTERM', 'SIGINT']) process.once(event, () => server.close());
    await server.connect(new StdioServerTransport());
  }
} catch (error) {
  await close();
  throw error;
}

function createServer(allowed = grants) {
  const server = toolServer(info, registry, allowed, event => {
    if (audit) console.error(JSON.stringify(event));
    if (process.connected && process.send) process.send({ audit: event }, () => {});
  }, requireRoots ? mounts : undefined);
  if (allowed.includes('@check-js')) registerCheck(server, root, temp, denied);
  for (const [namespace, base] of mounts) {
    if (!allowed.includes(namespace)) continue;
    const backend = backends.get(namespace);
    if (allowed.includes('@browse:' + namespace)) registerDiscovery(server, namespace, base, backend, denied);
    server.registerTool(namespace + '_read_file', {
      namespace,
      description: '读取项目文本文件 / Read a UTF-8 project file (max 512000 bytes)',
      inputSchema: z.strictObject({ path: z.string().min(1).max(4096) })
    }, async ({ path: name }, { signal, onprogress }) => {
      try {
        const result = await backend.read(await relativeTarget(base, name), signal, onprogress);
        return result.isError ? denied() : result;
      } catch { return denied(); }
    });
  }
  if (allowed.includes('@terminal')) {
    const commands = { node_version: ['--version'], pwd: ['-p', 'process.cwd()'] };
    server.registerTool('local_terminal', {
      namespace: 'local',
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
  return server;
}
