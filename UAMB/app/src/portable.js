const { app, BrowserWindow, session, ipcMain, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const runtime = path.join(process.resourcesPath, 'node-runtime', process.platform === 'win32' ? 'node.exe' : 'node');
const check = process.argv.includes('--check-install');
let win, automation, quitting = false;
const gateway = require('./dashboard').dashboard({
  getWindow: () => win, isQuitting: () => quitting,
  resolveNodeRuntime: () => runtime, addLog: () => {}
});
app.on('before-quit', event => {
  if (quitting) return;
  event.preventDefault();
  quitting = true;
  (automation ? automation.stop() : gateway.stop()).finally(() => app.quit());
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
  const file = path.join(__dirname, 'renderer/index.html');
  const { manager } = await import('./automation.mjs');
  automation = manager({
    runtime, base:__dirname, storage:app.getPath('userData'), stopGateway:()=>gateway.stop(),
    notify:()=>{ if (!win.isDestroyed()) win.webContents.send('auto:changed'); },
    async choose(folder) {
      const pick = await dialog.showOpenDialog(win,{properties:[folder?'openDirectory':'openFile']});
      return pick.canceled ? undefined : pick.filePaths[0];
    },
    async confirm(message,detail) {
      const result = await dialog.showMessageBox(win,{type:'warning',message,detail,
        buttons:['取消','本次批准'],defaultId:0,cancelId:0});
      return !quitting && result.response===1;
    }
  });
  ipcMain.handle('automation',async (event,op,input)=>{
    if (quitting || event.senderFrame!==win.webContents.mainFrame ||
        event.senderFrame.url !== require('node:url').pathToFileURL(file).href) throw Error('Unavailable');
    try { return await automation.dispatch(op,input); }
    catch(error) { return {error:/^[\u4e00-\u9fff]/.test(error.message)?error.message:'操作失败，请检查配置和权限'}; }
  });
  await win.loadFile(file);
  if (check) {
    for (const file of ['gateway.mjs', 'web/native-host.mjs', 'web/extension/manifest.json']) {
      fs.accessSync(path.join(app.getAppPath(), file));
    }
    const ok = await win.webContents.executeJavaScript(`(async () => {
      const state = await window.bridge.gateway('state');
      const result = await window.bridge.webSetup('check', 'chrome');
      const auto = await window.bridge.auto('state');
      return !auto.error && !auto.active && !!document.getElementById('arm') && state.status === 'stopped' && /^[a-p]{32}$/.test(result.id) && !!document.getElementById('webRegister');
    })()`);
    app.exit(ok ? 0 : 1);
  }
}).catch(error => { console.error(error); app.exit(1); });
