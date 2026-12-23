const { app, BrowserWindow, session } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const runtime = path.join(process.resourcesPath, 'node-runtime', process.platform === 'win32' ? 'node.exe' : 'node');
const check = process.argv.includes('--check-install');
let win, quitting = false;
const gateway = require('./dashboard').dashboard({
  getWindow: () => win, isQuitting: () => quitting,
  resolveNodeRuntime: () => runtime, addLog: () => {}
});
app.on('before-quit', event => {
  if (quitting) return;
  event.preventDefault();
  quitting = true;
  gateway.stop().finally(() => app.quit());
});
app.on('window-all-closed', () => app.quit());
app.whenReady().then(async () => {
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  win = new BrowserWindow({ width: 920, height: 790, minWidth: 520, minHeight: 480,
    show: !check, autoHideMenuBar: true, backgroundColor: '#f3f6fb',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: true,
      contextIsolation: true, nodeIntegration: false } });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', event => event.preventDefault());
  await win.loadFile(path.join(__dirname, 'renderer/index.html'));
  if (check) {
    for (const file of ['gateway.mjs', 'web/native-host.mjs', 'web/extension/manifest.json']) {
      fs.accessSync(path.join(app.getAppPath(), file));
    }
    const ok = await win.webContents.executeJavaScript(`(async () => {
      const state = await window.bridge.gateway('state');
      const result = await window.bridge.webSetup('check', 'chrome');
      return state.status === 'stopped' && /^[a-p]{32}$/.test(result.id) && !!document.getElementById('webRegister');
    })()`);
    app.exit(ok ? 0 : 1);
  }
}).catch(error => { console.error(error); app.exit(1); });
