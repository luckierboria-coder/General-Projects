// Opt-in public page smoke test. Never enter text on the site, submit, or sign in.
import { puppeteer } from '../node_modules/chrome-devtools-mcp/build/src/third_party/index.js';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';

const targets = [
  'chatgpt.com/', 'claude.ai/new', 'gemini.google.com/app', 'grok.com/',
  'chat.deepseek.com/', 'chat.qwen.ai/', 'www.kimi.com/', 'www.doubao.com/chat/',
  'www.perplexity.ai/', 'copilot.microsoft.com/', 'chat.mistral.ai/', 'poe.com/',
  'www.meta.ai/', 'yuanbao.tencent.com/', 'chat.z.ai/', 'chatglm.cn/'
];
const dir = mkdtempSync(join(tmpdir(), 'web-public-'));
const web = resolve(process.env.WEB_DIR || 'web');
const profile = join(dir, 'profile'), config = join(dir, 'config');
mkdirSync(profile);
const windows = process.platform === 'win32';
if (windows && process.env.GITHUB_ACTIONS !== 'true') throw Error('Use an isolated Windows CI runner');
const registry = 'HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\org.uamb.web';
if (windows) {
  execFileSync(process.execPath, [join(web, 'register-windows.mjs')], {env: { ...process.env, APPDATA: config }});
} else {
  execFileSync(process.execPath, [join(web, 'register-linux.mjs'), '--config-home', config, '--user-data-dir', profile]);
}
let browser;
try {
  browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH, headless: true, pipe: true, enableExtensions: true,
    userDataDir: profile, env: { SystemRoot: process.env.SystemRoot, ComSpec: process.env.ComSpec, PATHEXT: process.env.PATHEXT, TEMP: dir, TMP: dir, USERPROFILE: dir, LOCALAPPDATA: dir, APPDATA: config, PATH: process.env.PATH, HOME: dir, XDG_CONFIG_HOME: config, CHROME_USER_DATA_DIR: profile },
    args: ['--enable-unsafe-extension-debugging','--disable-background-networking','--disable-sync']
  });
  const id = await browser.installExtension(join(web, 'extension'));
  const extension = (await browser.extensions()).get(id);
  const popup = await browser.newPage({ background: true });
  for (const target of targets) {
    const url = new URL('https://' + target);
    const row = { host: url.host, stage: 'navigation' };
    const page = await browser.newPage();
    try {
      const response = await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 15000 });
      row.status = response?.status();
      if (row.status !== 200) continue;
      await delay(3500);
      if (new URL(page.url()).origin !== url.origin) { row.stage = 'redirect'; continue; }
      row.stage = 'editor';
      row.editors = await page.evaluate(() => [...document.querySelectorAll('textarea,[contenteditable=""],[contenteditable=true],[contenteditable=plaintext-only]')]
        .filter(el => !el.matches(':disabled,[readonly],[aria-disabled=true]') &&
          el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) &&
          el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0)
        .map(el => el.tagName === 'TEXTAREA' ? 'textarea' : 'rich').slice(0, 5));
      if (!row.editors.length) continue;
      row.stage = 'toolbar';
      await page.bringToFront();
      await page.triggerExtensionAction(extension);
      await popup.goto('chrome-extension://' + id + '/popup.html');
      await popup.waitForFunction(() => !document.querySelector('#source').disabled, { polling: 100, timeout: 4000 });
      if (await popup.$eval('#origin', el => el.textContent) !== url.origin) continue;
      row.stage = 'diagnostic';
      // Fixed diagnostic supplied by the test harness in the extension popup only.
      await popup.evaluate(() => {
        document.querySelector('#source').value = JSON.stringify({ tool:'local_terminal', arguments:{ command:'node_version' } });
        document.querySelector('#review').click();
        document.querySelector('#run').click();
      });
      await popup.waitForFunction(() => !document.querySelector('#result').hidden ||
        !!document.querySelector('#notice').dataset.failure, { polling: 100, timeout: 10000 });
      row.failure = await popup.$eval('#notice', el => el.dataset.failure);
      if (row.failure) continue;
      if (await popup.$eval('#value', el => el.value) === process.version &&
          new URL(page.url()).origin === url.origin) row.stage = 'local-ok';
    } catch (error) {
      row.error = error.name;
    } finally {
      console.log('UAMB_PUBLIC', JSON.stringify(row));
      await page.close();
    }
  }
} finally {
  await browser?.close();
  if (windows) execFileSync('reg.exe', ['delete', registry, '/f']);
  rmSync(dir, { recursive: true, force: true });
}
