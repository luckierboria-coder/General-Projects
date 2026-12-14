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
  manageUsage: () => ipcRenderer.invoke("pic:manage-usage"),
  apiKeyAccounts: () => ipcRenderer.invoke("pic:api-key-accounts"),
  addApiKey: (label,key) => ipcRenderer.invoke("pic:api-key-add",label,key),
  selectApiKey: id => ipcRenderer.invoke("pic:api-key-select",id),
  removeApiKey: id => ipcRenderer.invoke("pic:api-key-remove",id),
  apiKeyModels: () => ipcRenderer.invoke("pic:api-key-models"),
  apiKeyTest: (id,model) => ipcRenderer.invoke("pic:api-key-test",id,model),
  cancelApiKeyRequest: () => ipcRenderer.invoke("pic:api-key-cancel"),
  onApiKeyDelta: listener => {
    const handler = (_event: Electron.IpcRendererEvent, value: unknown) => {
      if (typeof value === "string") listener(value);
    };
    ipcRenderer.on("pic:api-key-delta",handler);
    return () => ipcRenderer.removeListener("pic:api-key-delta",handler);
  },
  manageApiBilling: () => ipcRenderer.invoke("pic:manage-api-billing")
};
contextBridge.exposeInMainWorld("pic", bridge);
