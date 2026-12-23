import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { readFile, mkdtemp, copyFile, writeFile, rm } from 'node:fs/promises';
import { desktopGateway } from '../src/desktop-gateway.js';
import { validate, connection } from '../web/extension/request.mjs';

const web = resolve(process.env.WEB_DIR || 'web');
const digest = value => createHash('sha256').update(value).digest('hex');
const manifest = JSON.parse(await readFile(join(web, 'extension/manifest.json')));
const id = digest(Buffer.from(manifest.key, 'base64')).slice(0, 32)
  .replace(/[a-f0-9]/g, c => String.fromCharCode(97 + parseInt(c, 16)));
const diagnostic = { tool: 'local_terminal', arguments: { command: 'node_version' } };

function send(message, origin = 'chrome-extension://' + id + '/') {
  return new Promise((accept, reject) => {
    const child = spawn(process.execPath, [join(web, 'native-host.mjs'), origin], { timeout: 24000 });
    const data = Buffer.from(JSON.stringify(message));
    const header = Buffer.alloc(4);
    header.writeUInt32LE(data.length);
    let reply = Buffer.alloc(0);
    child.on('error', reject);
    child.stdout.on('data', part => {
      reply = Buffer.concat([reply, part]);
      if (reply.length >= 4 && reply.length >= 4 + reply.readUInt32LE()) child.stdin.end();
    });
    child.on('close', code => {
      if (code || !reply.length) return reject(Error('Host closed: ' + code));
      try { accept(JSON.parse(reply.subarray(4))); } catch (error) { reject(error); }
    });
    child.stdin.write(Buffer.concat([header, data]));
  });
}

test('web native host verifies origin, request shape and fixed diagnostic', async () => {
  await assert.rejects(send({ request: diagnostic }, 'chrome-extension://other/'), /closed: 2/);
  assert.deepEqual(await send({ request: diagnostic }), { ok: true, value: process.version });
  assert.deepEqual(await send({ request: { ...diagnostic, arguments: { command: 'pwd' } } }), { ok: false });
  assert.throws(() => validate({ ...diagnostic, token: 'untrusted' }));
  assert.throws(() => connection('http://example.com/mcp', 'a'.repeat(64)));
  assert.throws(() => connection('http://127.0.0.1:1000/mcp', 'bad'));
});

test('web native host limits HTTP calls to explicitly shared tools', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'uamb-web-peer-'));
  let token;
  const gateway = desktopGateway({
    runtime: () => process.execPath, entry: resolve(web, '../gateway.mjs'), changed() {},
    clipboard: { writeText: value => token = value, readText: () => token, clear: () => token = '' }
  });
  t.after(async () => { await gateway.stop(); await rm(dir, { recursive: true, force: true }); });
  const entry = join(dir, 'test.mjs');
  await copyFile('tests/fixtures/approved.mjs', entry);
  const file = join(dir, 'registry.json');
  const data = JSON.stringify([{ name: 'demo', entry, sha256: digest(await readFile(entry)), tools: ['echo'] }]);
  await writeFile(file, data);
  const { url } = await gateway.shareTools({ file, digest: digest(data), tools: ['@demo.echo'] });
  gateway.copy();
  const request = { tool: 'ext_demo__echo', arguments: { text: '通用' } };
  assert.deepEqual(await send({ action: 'list', url, token }), {
    ok: true, tools: [{ name: 'ext_demo__echo', fields: [{ key: 'text', type: 'string', required: true }] }]
  });
  assert.deepEqual(await send({ action: 'list', url, token: 'a'.repeat(64) }), { ok: false });
  const reply = await send({ url, token, request });
  assert.equal(reply.ok, true);
  assert.equal(JSON.parse(reply.value).text, '通用');
  assert.deepEqual(await send({ url, token, request: { ...request, tool: 'ext_demo__private' } }), { ok: false });
  assert.deepEqual(await send({ url, token: 'a'.repeat(64), request }), { ok: false });
});

test('Windows host plans bind one paired extension under the selected browser', async () => {
  const { registrationPlan } = await import('../web/register-windows.mjs');
  for (const edge of [true, false]) {
    const plan = registrationPlan({ root: 'C:\\uamb', appData: 'C:\\sample', key: manifest.key, edge });
    assert.equal(plan.registryKey, 'HKCU\\Software\\' + (edge ? 'Microsoft\\Edge' : 'Google\\Chrome') +
      '\\NativeMessagingHosts\\org.uamb.web');
    assert.deepEqual(plan.manifest.allowed_origins, ['chrome-extension://' + id + '/']);
  }
});

test('Linux registration checks are read-only and detect replaced launchers and wrong pairing',
  { skip: process.platform !== 'linux' }, async t => {
    const dir = await mkdtemp(join(tmpdir(), 'web setup '));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const config = join(dir, 'profile');
    const inspect = (...args) => JSON.parse(execFileSync(process.execPath,
      [join(web, 'register-linux.mjs'), '--config-home', config, ...args],
      { env: { HOME: dir }, encoding: 'utf8' }));
    const initial = inspect('--check');
    assert.equal(initial.registered, false);
    await assert.rejects(readFile(initial.hostFile), { code: 'ENOENT' });
    assert.equal(inspect().registered, true);
    assert.equal(inspect('--edge', '--check').registered, false);
    assert.equal(inspect('--edge').registered, true);
    const host = JSON.parse(await readFile(initial.hostFile));
    host.allowed_origins.push('chrome-extension://other/');
    await writeFile(initial.hostFile, JSON.stringify(host));
    assert.equal(inspect('--check').registered, false);
    assert.equal(inspect('--edge', '--check').registered, true);
    await writeFile(initial.wrapper, '# changed');
    assert.equal(inspect('--edge', '--check').registered, false);
    assert.equal(await readFile(initial.wrapper, 'utf8'), '# changed');
  });
