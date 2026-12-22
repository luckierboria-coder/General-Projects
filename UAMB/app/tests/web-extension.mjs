// Adapted from the upstream Browser Companion extension harness.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, cpSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { puppeteer } from '../node_modules/chrome-devtools-mcp/build/src/third_party/index.js';

const temp = mkdtempSync(join(tmpdir(), 'uamb-web-'));
const profile = join(temp, 'profile');
const config = join(temp, 'config');
const web = resolve(process.env.WEB_DIR || 'web');
const ext = join(temp, 'extension');
mkdirSync(profile);
cpSync(join(web, 'extension'), ext, { recursive: true });
const manifest = JSON.parse(readFileSync(join(ext, 'manifest.json')));
assert.deepEqual(manifest.permissions.sort(), ['activeTab', 'nativeMessaging', 'scripting']);
assert(!manifest.host_permissions && !manifest.content_scripts);
// Background test tabs cannot click a toolbar icon. Grant only the test origins in a disposable copy.
manifest.host_permissions = ['http://127.0.0.1/*','http://localhost/*'];
writeFileSync(join(ext, 'manifest.json'), JSON.stringify(manifest));
const reg = JSON.parse(execFileSync(process.execPath, [join(web, 'register-linux.mjs'),
  '--config-home', config, '--user-data-dir', profile]));
const server = createServer((req, res) => {
  res.setHeader('content-type', 'text/html');
  res.end(req.url === '/a' ? '<article><pre id="sample"></pre></article><textarea></textarea>' : '<div><p id="sample"></p></div><div contenteditable="true"></div>');
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
let browser;
try {
  browser = await puppeteer.launch({ headless: true, pipe: true, enableExtensions: true, userDataDir: profile,
    executablePath: process.env.CHROME_PATH || '/usr/bin/chromium',
    env: { ...process.env, XDG_CONFIG_HOME: config, HOME: temp, CHROME_USER_DATA_DIR: profile },
    args: ['--enable-unsafe-extension-debugging', '--disable-background-networking','--disable-sync',
      ...(process.env.CI ? ['--no-sandbox'] : [])] });
  const id = await browser.installExtension(ext);
  assert.equal(id, reg.extensionId);
  const page = (await browser.pages())[0];
  const popup = await browser.newPage({ background: true });
  async function open(host, route, request) {
    await page.goto('http://' + host + ':' + server.address().port + route);
    await page.bringToFront();
    await page.evaluate(text => {
      const node = document.querySelector('#sample');
      node.textContent = text;
      const range = document.createRange();
      range.selectNodeContents(node);
      getSelection().addRange(range);
    }, JSON.stringify(request));
    await popup.goto('chrome-extension://' + id + '/popup.html');
    await popup.waitForFunction(() => !document.querySelector('#run').closest('section').hidden ||
      document.querySelector('#notice').textContent.length > 0, { polling: 100, timeout: 5000 });
  }
  const click = selector => popup.evaluate(s => document.querySelector(s).click(), selector);
  const read = selector => popup.$eval(selector, el => el.textContent);
  const diagnostic = { tool: 'local_terminal', arguments: { command: 'node_version' } };
  await open('127.0.0.1', '/a', diagnostic);
  assert.match(await read('#preview'), /node_version/);
  await click('#run');
  await popup.waitForFunction(() => !document.querySelector('#result').hidden ||
    document.querySelector('#notice').textContent.includes('未完成'), { polling: 100, timeout: 24000 });
  assert.equal(await popup.$eval('#value', el => el.value), process.version);
  await click('#insert');
  await page.waitForFunction(() => !!document.querySelector('textarea').value, { timeout: 5000 });
  assert.equal(await page.$eval('textarea', el => el.value), process.version);
  await click('#insert');
  await popup.waitForFunction(() => document.querySelector('#notice').textContent.includes('Copy manually'), { polling: 100, timeout: 5000 });
  await open('localhost', '/b', diagnostic);
  await page.evaluate(() => history.pushState({}, '', '/other'));
  await click('#run');
  await popup.waitForFunction(() => document.querySelector('#notice').textContent.includes('未完成'), { polling: 100, timeout: 5000 });
  await open('localhost', '/b', { tool: 'local_terminal', arguments: { command: 'pwd' } });
  assert.match(await read('#notice'), /Invalid/);
  console.log('Chromium: selection, review, native MCP, route change and denial OK');
} catch (error) {
  if (browser) for (const p of await browser.pages()) if (p.url().startsWith('chrome-extension://')) {
    console.log(await p.evaluate(() => document.querySelector('#notice')?.textContent));
  }
  throw error;
} finally {
  await browser?.close();
  server.close();
  rmSync(temp, { recursive: true, force: true });
}
