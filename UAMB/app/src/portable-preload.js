const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('bridge', {
  webSetup: (action, browser) => ipcRenderer.invoke('web:setup', action, browser),
  gateway: (...args) => ipcRenderer.invoke('gateway:control', ...args),
  onGateway: callback => ipcRenderer.on('gateway:changed', (_event, state) => callback(state))
});
