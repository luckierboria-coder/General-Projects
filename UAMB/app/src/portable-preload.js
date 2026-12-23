const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('bridge', {
  auto: (op,data) => ipcRenderer.invoke('automation',op,data),
  onAuto: callback => ipcRenderer.on('auto:changed',()=>callback()),
  webSetup: (action, browser) => ipcRenderer.invoke('web:setup', action, browser),
  gateway: (...args) => ipcRenderer.invoke('gateway:control', ...args),
  onGateway: callback => ipcRenderer.on('gateway:changed', (_event, state) => callback(state))
});
