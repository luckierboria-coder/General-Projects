import type { PicBridge } from "../../shared/api.js";

declare global {
  interface Window {
    pic: PicBridge;
  }
}

export {};
