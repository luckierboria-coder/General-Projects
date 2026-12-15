import { contextBridge, ipcRenderer } from "electron";
import type { ChatUpdate, PicBridge } from "../shared/api.js";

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
  manageApiBilling: () => ipcRenderer.invoke("pic:manage-api-billing"),
  listProviders: () => ipcRenderer.invoke("pic:providers"),
  listConversations: status => ipcRenderer.invoke("pic:conversations:list",status),
  createConversation: (providerAccountId,model,title) => ipcRenderer.invoke("pic:conversations:create",providerAccountId,model,title),
  openConversation: (id,before) => ipcRenderer.invoke("pic:conversations:open",id,before),
  renameConversation: (id,title) => ipcRenderer.invoke("pic:conversations:rename",id,title),
  archiveConversation: id => ipcRenderer.invoke("pic:conversations:archive",id),
  trashConversation: id => ipcRenderer.invoke("pic:conversations:trash",id),
  restoreConversation: id => ipcRenderer.invoke("pic:conversations:restore",id),
  getConcurrency: () => ipcRenderer.invoke("pic:chat:concurrency"),
  setConcurrency: limit => ipcRenderer.invoke("pic:chat:set-concurrency",limit),
  exportChats: id => ipcRenderer.invoke("pic:data:export",id),
  importChats: () => ipcRenderer.invoke("pic:data:import"),
  saveDeviceBackup: () => ipcRenderer.invoke("pic:data:save-device"),
  restoreDeviceBackup: () => ipcRenderer.invoke("pic:data:restore-device"),
  checkIntegrity: () => ipcRenderer.invoke("pic:data:integrity"),
  listMemories: (id,query,since) => ipcRenderer.invoke("pic:memory:list",id,query,since),
  memoryPreferences: id => ipcRenderer.invoke("pic:memory:preferences",id),
  setMemoryPreferences: (id,preferences) => ipcRenderer.invoke("pic:memory:set-preferences",id,preferences),
  captureMemory: (id,messageId,kind,scope,importance) => ipcRenderer.invoke("pic:memory:capture",id,messageId,kind,scope,importance),
  reviseMemory: (id,memoryId,content) => ipcRenderer.invoke("pic:memory:revise",id,memoryId,content),
  deleteMemory: (id,memoryId) => ipcRenderer.invoke("pic:memory:delete",id,memoryId),
  chatModels: id => ipcRenderer.invoke("pic:chat:models",id),
  sendChat: (id,model,content,consent) => ipcRenderer.invoke("pic:chat:send",id,model,content,consent),
  cancelChat: id => ipcRenderer.invoke("pic:chat:cancel",id),
  onChatUpdate: listener => {
    const handle = (_event: Electron.IpcRendererEvent, update: ChatUpdate) => listener(update);
    ipcRenderer.on("pic:chat:update",handle);
    return () => ipcRenderer.removeListener("pic:chat:update",handle);
  },
  searchConversations: (query,limit) => ipcRenderer.invoke("pic:conversations:search",query,limit)
};
contextBridge.exposeInMainWorld("pic", bridge);
