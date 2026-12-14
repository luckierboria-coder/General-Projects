import { app, BrowserWindow, ipcMain } from "electron";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { openDatabase, getSchemaVersion, getOrCreateDefaultProfile, type PicDatabase } from "./database.js";

const currentDirectory = dirname(fileURLToPath(import.meta.url));
let database: PicDatabase | undefined;

function createWindow(): void {
  const window = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 960,
    minHeight: 640,
    title: "Personal Infinite Chat",
    autoHideMenuBar: true,
    backgroundColor: "#101114",
    webPreferences: {
      preload: join(currentDirectory, "../preload/index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    }
  });

  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event, targetUrl) => {
    if (process.env.ELECTRON_RENDERER_URL && targetUrl.startsWith(process.env.ELECTRON_RENDERER_URL)) return;
    if (!targetUrl.startsWith("file://")) event.preventDefault();
  });

  if (process.env.ELECTRON_RENDERER_URL) void window.loadURL(process.env.ELECTRON_RENDERER_URL);
  else void window.loadFile(join(currentDirectory, "../renderer/index.html"));
}

app.whenReady().then(() => {
  const databasePath = join(app.getPath("userData"), "pic.sqlite");
  database = openDatabase(databasePath);
  getOrCreateDefaultProfile(database);

  ipcMain.handle("pic:get-status", () => ({
    ready: Boolean(database),
    appVersion: app.getVersion(),
    schemaVersion: database ? getSchemaVersion(database) : 0
  }));

  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
}).catch((error: unknown) => {
  console.error("PIC startup failed:", error instanceof Error ? error.message : "Unknown startup error");
  app.quit();
});

app.on("before-quit", () => database?.close());
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
