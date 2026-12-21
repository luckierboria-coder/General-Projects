// Run the real Codex MCP client without starting a model turn.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { randomUUID } from 'node:crypto';

const cli = await realpath(process.argv[2]);
const entry = await realpath(resolve(process.env.GATEWAY_ENTRY || 'dist/gateway/gateway.mjs'));
const home = await mkdtemp(join(tmpdir(), 'uamb codex '));
const project = join(home, 'project');
const marker = randomUUID();
let child;
try {
  await mkdir(project);
  await writeFile(join(project, 'sample.txt'), marker);
  await writeFile(join(home, 'outside.txt'), randomUUID());
  await writeFile(join(home, 'config.toml'), `
[mcp_servers.uamb]
command = ${JSON.stringify(process.execPath)}
args = ${JSON.stringify([entry, project, '--terminal'])}
[mcp_servers.strict]
command = ${JSON.stringify(process.execPath)}
args = ${JSON.stringify([entry, project, '--terminal', '--client-roots'])}
`);
  const env = { HOME: home, USERPROFILE: home, CODEX_HOME: home };
  for (const key of ['PATH', 'SystemRoot', 'TEMP', 'TMP', 'ComSpec', 'PATHEXT']) {
    if (process.env[key]) env[key] = process.env[key];
  }
  child = spawn(process.execPath, [cli, 'app-server'], {
    cwd: project, env, stdio: ['pipe', 'pipe', 'inherit']
  });
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  const send = msg => child.stdin.write(JSON.stringify(msg) + '\n');
  let seq = 0;
  async function request(method, params) {
    const id = ++seq;
    send({ id, method, params });
    const timer = setTimeout(() => child.kill(), 30000);
    try {
      while (true) {
        const { value, done } = await lines.next();
        assert(!done, 'Codex closed or timed out during ' + method);
        const msg = JSON.parse(value);
        if (msg.id !== id || msg.method) continue;
        assert(!msg.error, method + ': ' + msg.error?.message);
        return msg.result;
      }
    } finally {
      clearTimeout(timer);
    }
  }
  await request('initialize', {
    clientInfo: { name: 'uamb_test', version: '1' }, capabilities: { experimentalApi: true }
  });
  send({ method: 'initialized' });
  const { thread } = await request('thread/start', { cwd: project, ephemeral: true, sandbox: 'read-only' });
  const threadId = thread.id;
  const { data } = await request('mcpServerStatus/list', { threadId, serverName: 'uamb' });
  assert.equal(data[0].name, 'uamb');
  const strict = await request('mcpServerStatus/list', { threadId, serverName: 'strict' });
  assert.equal(strict.data[0].name, 'strict');
  // Codex 0.179.0 does not advertise roots. Never fall back to the local grant.
  assert.deepEqual(strict.data[0].tools, {});
  assert.deepEqual(Object.keys(data[0].tools).sort(), ['local_read_file', 'local_terminal']);
  const call = (tool, args) => request('mcpServer/tool/call', {
    threadId, server: 'uamb', tool, arguments: args
  });
  const read = await call('local_read_file', { path: 'sample.txt' });
  assert(!read.isError);
  assert.equal(read.content[0].text, marker);
  const pwd = await call('local_terminal', { command: 'pwd' });
  assert(!pwd.isError);
  assert.equal(await realpath(pwd.content[0].text), await realpath(project));
  const outside = await call('local_read_file', { path: '../outside.txt' });
  assert.equal(outside.isError, true);
  const shell = await call('local_terminal', { command: 'pwd && echo unexpected' });
  assert.equal(shell.isError, true);
  console.log('Codex stdio OK: discovery, strict Roots denial, read, pwd, traversal denial, shell denial');
} finally {
  if (child && child.exitCode === null && !child.signalCode) {
    const closed = once(child, 'close');
    child.stdin.end();
    const timer = setTimeout(() => child.kill(), 3000);
    await closed;
    clearTimeout(timer);
  }
  await rm(home, { recursive: true, force: true, maxRetries: 5 });
}
