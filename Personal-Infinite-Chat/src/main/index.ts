import { app, BrowserWindow, ipcMain, safeStorage, shell, session, type IpcMainInvokeEvent } from "electron";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { createChatGPT, CHATGPT_USAGE_URL } from "@siwc/local";
import { openDatabase, getSchemaVersion, getOrCreateDefaultProfile, type PicDatabase } from "./database.js";
import { makeCredentialEncryption } from "./credential-encryption.js";
import { AccountService, failure } from "./account-service.js";
import { ApiKeyVault } from "./api-key-vault.js";
import { ApiKeyService } from "./api-key-service.js";

const currentDirectory = dirname(fileURLToPath(import.meta.url));
const smoke = process.argv.includes("--pic-smoke-test");
const smokeDir = smoke ? mkdtempSync(join(tmpdir(), "pic-smoke-")) : undefined;
if (smokeDir) app.setPath("userData", smokeDir);
let database: PicDatabase | undefined;
let accounts: AccountService | undefined;
let apiKeys: ApiKeyService | undefined;
let window: BrowserWindow | null = null;
const rendererPath = resolve(currentDirectory, "../renderer/index.html");
const rendererUrl = !app.isPackaged && process.env.ELECTRON_RENDERER_URL
  ? new URL(process.env.ELECTRON_RENDERER_URL).href : pathToFileURL(rendererPath).href;
const trusted = (url: string) => {
  try { return new URL(url).href === rendererUrl; } catch { return false; }
};
function guard(event: IpcMainInvokeEvent): void {
  if (!window || event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame ||
      !trusted(event.senderFrame?.url ?? "")) throw new Error("Untrusted renderer");
}
function register(channel: string, handler: (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown): void {
  ipcMain.handle(channel, async (event, ...args) => {
    try { guard(event); return await handler(event, ...args); }
    catch (error) { return failure(error); }
  });
}
function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1440, height: 920, minWidth: 960, minHeight: 640,
    title: "Personal Infinite Chat", show: !smoke, autoHideMenuBar: true,
    backgroundColor: "#101114",
    webPreferences: {
      preload: join(currentDirectory, "../preload/index.cjs"),
      contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true
    }
  });
  window = win;
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (event, url) => { if (!trusted(url)) event.preventDefault(); });
  win.webContents.on("will-attach-webview", event => event.preventDefault());
  win.on("closed", () => { accounts?.close(); if (window === win) window = null; });
  return win;
}

if (!smoke && !app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => { if (window) { if (window.isMinimized()) window.restore(); window.focus(); } });
  app.whenReady().then(async () => {
    session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
    if (app.isPackaged) session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      if (details.resourceType === "mainFrame" && trusted(details.url)) {
        callback({ responseHeaders: { ...details.responseHeaders,
          "Content-Security-Policy": ["default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; base-uri 'none'; frame-src 'none'; form-action 'none'"] } });
      } else callback({ responseHeaders: details.responseHeaders });
    });
    database = openDatabase(join(app.getPath("userData"), "pic.sqlite"));
    getOrCreateDefaultProfile(database);
    const encryption = makeCredentialEncryption(safeStorage);
    accounts = new AccountService(createChatGPT({
      appName: "Personal Infinite Chat", appId: "personal-infinite-chat",
      redirectPort: 0, storageDir: join(app.getPath("userData"), "siwc"),
      credentialEncryption: encryption, sendHostId: true,
      openBrowser: async url => {
        const target = new URL(url);
        if (target.origin !== "https://auth.openai.com" || target.username || target.password) throw new Error("Invalid authorization destination");
        await shell.openExternal(target.href);
      }
    }));
    apiKeys = new ApiKeyService(
      new ApiKeyVault(join(app.getPath("userData"), "api-keys.enc"), encryption),
      database, "local-default"
    );
    ipcMain.handle("pic:get-status", event => {
      guard(event);
      return { ready: true, appVersion: app.getVersion(), schemaVersion: getSchemaVersion(database!) };
    });
    register("pic:accounts", () => accounts!.accounts());
    register("pic:sign-in", (_e, mode, id) => accounts!.signIn(mode, id));
    register("pic:cancel-sign-in", () => accounts!.cancelSignIn());
    register("pic:select-account", (_e, id) => accounts!.select(id));
    register("pic:disconnect", () => accounts!.disconnect());
    register("pic:models", () => accounts!.models());
    register("pic:test-response", (e, id, model) => accounts!.testResponse(id, model, delta => {
      if (!e.sender.isDestroyed()) e.sender.send("pic:delta", delta);
    }));
    register("pic:cancel-response", () => accounts!.cancelResponse());
    register("pic:manage-usage", async () => { await shell.openExternal(CHATGPT_USAGE_URL); return { ok: true, value: undefined }; });
    register("pic:api-key-accounts", () => apiKeys!.list());
    register("pic:api-key-add", (_e, label, key) => apiKeys!.add(label, key));
    register("pic:api-key-select", (_e, id) => apiKeys!.select(id));
    register("pic:api-key-remove", (_e, id) => apiKeys!.remove(id));
    register("pic:api-key-models", () => apiKeys!.models());
    register("pic:api-key-test", (e, id, model) => apiKeys!.testResponse(id, model, delta => {
      if (!e.sender.isDestroyed()) e.sender.send("pic:api-key-delta", delta);
    }));
    register("pic:api-key-cancel", () => apiKeys!.cancel());
    register("pic:manage-api-billing", async () => {
      await shell.openExternal("https://platform.openai.com/usage");
      return { ok: true, value: undefined };
    });
    const win = createWindow();
    await win.loadURL(rendererUrl);
    if (smoke) {
      // No OAuth, network inference, or real user data in CI.
      const probe = "synthetic-pic-credential";
      const encrypted = await encryption.encrypt(probe);
      if (Buffer.from(encrypted).includes(Buffer.from(probe)) || await encryption.decrypt(encrypted) !== probe)
        throw new Error("DPAPI round-trip failed");
      const result = await win.webContents.executeJavaScript("window.pic.getStatus()");
      if (!result?.ready || result.schemaVersion !== 1) throw new Error("IPC/database startup failed");
      const state = await win.webContents.executeJavaScript(`(async () => {
        for (let i = 0; i < 20; i++) {
          const result = await window.pic.accounts();
          if (result.ok || result.code !== "connection_busy") return result;
          await new Promise(resolve => setTimeout(resolve, 100));
        }
        return {ok:false,code:"connection_busy"};
      })()`);
      if (!state?.ok || state.value.status !== "disconnected") throw new Error("DevKit startup failed");
      app.exit(0);
    }
  }).catch(() => { console.error("PIC startup or smoke test failed."); app.exit(1); });
}
app.on("before-quit", () => { accounts?.close(); apiKeys?.close(); database?.close(); });
app.on("window-all-closed", () => app.quit());
process.on("exit", () => {
  if (smokeDir) { try { database?.close(); } catch {} try { rmSync(smokeDir, { recursive: true, force: true }); } catch {} }
});
