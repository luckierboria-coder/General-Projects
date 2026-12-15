import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("pic2", {
  getStatus: () => ipcRenderer.invoke("pic2:get-status")
});
