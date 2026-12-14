import { contextBridge, ipcRenderer } from "electron";
import type { PicBridge } from "../shared/api.js";

const bridge: PicBridge = {
  getStatus: () => ipcRenderer.invoke("pic:get-status")
};

contextBridge.exposeInMainWorld("pic", bridge);
