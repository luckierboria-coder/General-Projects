// Run only on an isolated CI desktop. The native picker is the only UI stub.
const { app, dialog, clipboard } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');

if (!process.env.CI) throw Error('Requires an isolated CI desktop');
const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'uamb-ui-'));
app.setPath('appData', tmp);
const root = fs.mkdtempSync(path.join(tmp, 'project-'));
fs.writeFileSync(path.join(root, 'sample.txt'), 'desktop');
dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [root] });
setTimeout(() => app.exit(1), 45000).unref();
app.once('browser-window-created', (_event, win) => {
  win.webContents.once('did-finish-load', async () => {
    const run = code => win.webContents.executeJavaScript(code);
    async function wait(condition) {
      for (let i = 0; i < 200; i++) {
        if (await run(condition)) return;
        await delay(100);
      }
      throw Error('Timeout waiting for ' + condition);
    }
    try {
      await wait('!gatewayStart.disabled');
      await run('gatewayTerminal.click(); gatewayStart.click()');
      await wait("gatewayStatus.dataset.state === 'running'");
      const url = await run('gatewayUrl.textContent');
      await run('gatewayCopy.click()');
      await wait('!gatewayNotice.hidden');
      const token = clipboard.readText();
      assert.ok(/^[0-9a-f]{64}$/.test(token));
      const client = new Client({ name: 'ui-test', version: '1' });
      await client.connect(new StreamableHTTPClientTransport(new URL(url), {
        requestInit: { headers: { Authorization: 'Bearer ' + token } }
      }));
      const read = await client.callTool({ name: 'local_read_file', arguments: { path: 'sample.txt' } });
      assert.equal(read.content[0].text, 'desktop');
      const pwd = await client.callTool({ name: 'local_terminal', arguments: { command: 'pwd' } });
      assert.equal(fs.realpathSync.native(pwd.content[0].text), fs.realpathSync.native(root));
      await client.close();
      await run('gatewayStop.click()');
      await wait("gatewayStatus.dataset.state === 'stopped'");
      await assert.rejects(fetch(url));
      console.log('Electron start, copy, SDK read, pwd and stop passed');
      app.quit();
    } catch (error) {
      console.error(error.message);
      app.exit(1);
    }
  });
});
require('./src/main');
