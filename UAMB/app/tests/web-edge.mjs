// Run only on a disposable GitHub-hosted Windows worker.
import { puppeteer } from '../node_modules/chrome-devtools-mcp/build/src/third_party/index.js';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';

if (process.platform !== 'win32' || process.env.GITHUB_ACTIONS !== 'true') throw Error('Windows CI only');
const web = resolve(process.env.WEB_DIR || 'web');
const edge = join(process.env['ProgramFiles(x86)'], 'Microsoft/Edge/Application/msedge.exe');
const profile = mkdtempSync(join(tmpdir(), 'uamb-edge-'));
const key = 'HKCU\\Software\\Microsoft\\Edge\\NativeMessagingHosts\\org.uamb.web';
let browser;
try {
  const record = JSON.parse(execFileSync(process.execPath, [join(web, 'register-windows.mjs'), '--edge']));
  assert.equal(record.registered, true);
  browser = await puppeteer.launch({ executablePath: edge, userDataDir: profile,
    headless: true, pipe: true, enableExtensions: true,
    args: ['--enable-unsafe-extension-debugging', '--disable-background-networking', '--disable-sync'] });
  console.log('Edge runtime', await browser.version());
  const id = await browser.installExtension(join(web, 'extension'));
  assert.equal(id, record.extensionId);
  const popup = await browser.newPage();
  await popup.goto('chrome-extension://' + id + '/popup.html');
  await popup.click('#testHost');
  await popup.waitForFunction(() => !document.querySelector('#testHost').disabled);
  const status = await popup.$eval('#hostStatus', el => el.textContent);
  assert(status.includes('Connected') && status.endsWith(process.version), status);
  console.log('Edge extension to native Node diagnostic passed', process.version);
} finally {
  await browser?.close();
  execFileSync('reg.exe', ['delete', key, '/f']);
  rmSync(profile, {recursive:true, force:true, maxRetries:5});
}
