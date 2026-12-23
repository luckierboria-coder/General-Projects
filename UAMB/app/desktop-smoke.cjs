// Run only on an isolated CI desktop. Native pickers and approval dialog are stubbed.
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
const digest = value => require('node:crypto').createHash('sha256').update(value).digest('hex');
const peerDir = fs.mkdtempSync(path.join(tmp, 'peer-'));
const entry = path.join(peerDir, 'service.mjs');
const registry = path.join(tmp, 'registry.json');
const broken = path.join(peerDir, 'offline');
fs.writeFileSync(entry, "if (fs.existsSync(process.argv[2])) process.exit(1);\n" +
  fs.readFileSync(path.join(__dirname, 'tests/fixtures/approved.mjs'), 'utf8'));
const manifest = JSON.stringify([{ name: 'demo', entry, sha256: digest(fs.readFileSync(entry)),
  args: ['offline'], tools: ['echo'] }]);
fs.writeFileSync(registry, manifest);
process.env.UAMB_REGISTRY_PATH = registry;
process.env.UAMB_REGISTRY_SHA256 = digest(manifest);
const root = fs.mkdtempSync(path.join(tmp, 'project-'));
fs.writeFileSync(path.join(root, 'sample.txt'), 'desktop');
fs.writeFileSync(path.join(root, 'test.mjs'), 'export const n = 1;');
dialog.showOpenDialog = async (_win, options) => ({
  canceled: false, filePaths: [options.properties.includes('openFile') ? registry : root]
});
let response = 0;
dialog.showMessageBox = async (_win, options) => {
  assert.equal(options.defaultId, 0);
  assert.equal(options.cancelId, 0);
  if (options.message.includes('UAMB Web')) {
    assert.ok(options.detail.includes('org.uamb.web.json'));
    return { response };
  }
  assert.ok(options.detail.includes(registry));
  return { response };
};
setTimeout(() => app.exit(1), 75000).unref();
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
      await run('document.getElementById("tab-ai").click()');
      await wait('!document.getElementById("panel-ai").hidden && !!originalLocal.onclick && !!copyChrome.onclick');
      if (process.env.GITHUB_ACTIONS === "true") {
        await run('webSetup.open = true; webRegister.click()');
        await wait("webStatus.textContent.includes('Cancelled')");
        response = 1;
        for (const browser of ['chrome', 'edge']) {
          await run('webBrowser.value = "' + browser + '"; webBrowser.onchange(); webRegister.click()');
          await wait("!webRegister.disabled");
          assert.match(await run('webStatus.textContent'), /Registration matches/);
          await run('webCheck.click()');
          await wait("!webCheck.disabled");
          assert.match(await run('webStatus.textContent'), /Registration matches/);
          assert.match(await run('webPath.textContent'), /[a-p]{32}/);
        }
        response = 0;
        await run('webSetup.open = false');
        console.log('Desktop Chrome and Edge registration, cancellation and readback OK');
      }
      await run('gatewayHealth.closest("details").open = true');
      async function checkHealth(expected) {
        await run('gatewayHealth.click()');
        await wait('!gatewayHealth.disabled');
        assert.match(await run('gatewayPeers.textContent'), expected);
      }
      await checkHealth(/demo · 可用/);
      fs.writeFileSync(broken, '');
      await checkHealth(/demo · 连接失败/);
      fs.unlinkSync(broken);
      await checkHealth(/demo · 可用/);
      fs.appendFileSync(registry, ' ');
      await checkHealth(/校验失败/);
      assert.equal(await run('gatewayPeers.childElementCount'), 0);
      async function act(id, expected) {
        await run('gateway' + id + '.click()');
        await wait('!gatewayHealth.disabled');
        assert.match(await run('gatewayPeers.textContent'), expected);
      }
      await act('Review', /注册表已变/);
      assert.match(await run('gatewayPeers.textContent'), /echo/);
      assert.equal(await run('gatewayApprove.hidden'), false);
      await act('Approve', /已取消/);
      await checkHealth(/校验失败/);
      response = 1;
      await act('Review', /注册表已变/);
      fs.appendFileSync(registry, ' ');
      await act('Approve', /已过期/);
      await checkHealth(/校验失败/);
      await act('Review', /注册表已变/);
      await act('Approve', /本次运行已批准/);
      await checkHealth(/demo · 可用/);
      await act('Review', /已批准/);
      assert.equal(await run('gatewayApprove.hidden'), true);
      await act('Revoke', /已撤销/);
      await checkHealth(/选择并批准/);
      await act('Choose', /候选配置/);
      await act('Approve', /本次运行已批准/);
      await checkHealth(/demo · 可用/);
      await run('gatewayRoots.click()');
      assert.equal(await run('gatewayShareTools.disabled'), true);
      await run('gatewayRoots.click()');
      // Health approval cannot substitute for separate sharing confirmation.
      response = 0;
      await run('gatewayShareTools.click()');
      await wait('!gatewayShareTools.disabled');
      assert.equal(await run('gatewayStatus.dataset.state'), 'stopped');
      response = 1;
      await run('gatewayShareTools.click()');
      await wait("gatewayStatus.dataset.state === 'running'");
      assert.match(await run('gatewayRoot.textContent'), /@demo.echo/);
      const remoteUrl = await run('gatewayUrl.textContent');
      await run('gatewayCopy.click()');
      await wait('!gatewayNotice.hidden');
      const remoteToken = clipboard.readText();
      const remote = new Client({ name: 'desktop-tools', version: '1' });
      await remote.connect(new StreamableHTTPClientTransport(new URL(remoteUrl), {
        requestInit: { headers: { Authorization: 'Bearer ' + remoteToken } }
      }));
      assert.deepEqual((await remote.listTools()).tools.map(t => t.name), ['ext_demo__echo']);
      const echoed = await remote.callTool({ name: 'ext_demo__echo', arguments: { text: 'remote' } });
      assert.equal(JSON.parse(echoed.content[0].text).text, 'remote');
      await run('gatewayStop.click()');
      await wait("gatewayStatus.dataset.state === 'stopped'");
      await assert.rejects(remote.listTools());
      await remote.close();
      fs.appendFileSync(entry, ' ');
      await act('Review', /入口文件不可读或哈希不符/);
      assert.equal(await run('gatewayApprove.hidden'), true);
      await run('gatewayHealth.closest("details").open = false');
      await run('gatewayRoots.click(); gatewayCheckJS.click(); gatewayBrowse.click(); gatewayTerminal.click(); gatewayStart.click()');
      await wait("gatewayStatus.dataset.state === 'running'");
      const url = await run('gatewayUrl.textContent');
      await run('gatewayCopy.click()');
      await wait('!gatewayNotice.hidden');
      const token = clipboard.readText();
      assert.notEqual(token, remoteToken);
      assert.equal((await fetch(url, { headers: { Authorization: 'Bearer ' + remoteToken } })).status, 401);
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
