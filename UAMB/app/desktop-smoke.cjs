// Run only on an isolated CI desktop. The native picker is the only UI stub.
const { app, dialog, clipboard } = require('electron');
const { ListRootsRequestSchema } = require('@modelcontextprotocol/sdk/types.js');
const { pathToFileURL } = require('node:url');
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
fs.writeFileSync(path.join(root, 'test.mjs'), 'export const n = 1;');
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
      await run('gatewayRoots.click(); gatewayCheckJS.click(); gatewayBrowse.click(); gatewayTerminal.click(); gatewayStart.click()');
      await wait("gatewayStatus.dataset.state === 'running'");
      const url = await run('gatewayUrl.textContent');
      await run('gatewayCopy.click()');
      await wait('!gatewayNotice.hidden');
      const token = clipboard.readText();
      assert.ok(/^[0-9a-f]{64}$/.test(token));
      const client = new Client({ name: 'ui-test', version: '1' }, { capabilities: { roots: { listChanged: true } } });
      let roots = [{ uri: pathToFileURL(fs.realpathSync.native(root)).href }];
      client.setRequestHandler(ListRootsRequestSchema, () => ({ roots }));
      await client.connect(new StreamableHTTPClientTransport(new URL(url), {
        requestInit: { headers: { Authorization: 'Bearer ' + token } }
      }));
      const listing = await client.callTool({ name: 'local_list_files', arguments: {} });
      assert.ok(JSON.parse(listing.content[0].text).results.some(row => row.path === 'sample.txt'));
      const info = await client.callTool({ name: 'local_file_info', arguments: { path: 'test.mjs' } });
      assert.equal(JSON.parse(info.content[0].text).type, 'file');
      const checked = await client.callTool({ name: 'local_check_js', arguments: { path: 'test.mjs' } });
      assert.equal(JSON.parse(checked.content[0].text).valid, true);
      const search = await client.callTool({ name: 'local_search_files', arguments: { query: 'desktop' } });
      assert.equal(JSON.parse(search.content[0].text).results[0].match, 'content');
      const read = await client.callTool({ name: 'local_read_file', arguments: { path: 'sample.txt' } });
      assert.equal(read.content[0].text, 'desktop');
      const pwd = await client.callTool({ name: 'local_terminal', arguments: { command: 'pwd' } });
      assert.equal(fs.realpathSync.native(pwd.content[0].text), fs.realpathSync.native(root));
      await wait("window.bridge.getState().then(s => s.logs.some(line => line.includes('[gateway] check_js ok')))");
      roots = [];
      await client.sendRootsListChanged();
      assert.deepEqual((await client.listTools()).tools, []);
      assert.ok((await client.callTool({ name: 'local_read_file', arguments: { path: 'sample.txt' } })).isError);
      await client.close();
      await run('gatewayStop.click()');
      await wait("gatewayStatus.dataset.state === 'stopped'");
      await assert.rejects(fetch(url));
      console.log('Electron start, copy, SDK Roots grant and withdrawal, info, JS check, list, search, read, pwd and stop passed');
      app.quit();
    } catch (error) {
      console.error(error.message);
      app.exit(1);
    }
  });
});
require('./src/main');
