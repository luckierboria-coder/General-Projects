import { contextBridge, ipcRenderer } from "electron";
import type { PicBridge } from "../shared/api.js";

const bridge: PicBridge = {
  getStatus: () => ipcRenderer.invoke("pic:get-status"),
  accounts: () => ipcRenderer.invoke("pic:accounts"),
  signIn: (mode, id) => ipcRenderer.invoke("pic:sign-in", mode, id),
  cancelSignIn: () => ipcRenderer.invoke("pic:cancel-sign-in"),
  selectAccount: id => ipcRenderer.invoke("pic:select-account", id),
  disconnect: () => ipcRenderer.invoke("pic:disconnect"),
  models: () => ipcRenderer.invoke("pic:models"),
  testResponse: (id, model) => ipcRenderer.invoke("pic:test-response", id, model),
  cancelResponse: () => ipcRenderer.invoke("pic:cancel-response"),
  onDelta: listener => {
    const handler = (_event: Electron.IpcRendererEvent, value: unknown) => {
      if (typeof value === "string") listener(value);
    };
    ipcRenderer.on("pic:delta", handler);
    return () => ipcRenderer.removeListener("pic:delta", handler);
  },
  manageUsage: () => ipcRenderer.invoke("pic:manage-usage")
};
contextBridge.exposeInMainWorld("pic", bridge);
