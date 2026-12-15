import { app, BrowserWindow, clipboard, dialog, ipcMain, net, safeStorage, shell, session, type IpcMainInvokeEvent } from "electron";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mkdtempSync, rmSync } from "node:fs";
import { mkdtemp, open as openFile, realpath, rename, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { createChatGPT, CHATGPT_USAGE_URL } from "@siwc/local";
import { createProviderAccount, LATEST_SCHEMA_VERSION, openDatabase, getSchemaVersion, getOrCreateDefaultProfile, type PicDatabase } from "./database.js";
import { makeCredentialEncryption } from "./credential-encryption.js";
import { SignInBrowser } from "./sign-in-browser.js";
import { installSystemNetworkFetch } from "./system-network.js";
import { AccountService, failure } from "./account-service.js";
import { prepareDeviceDirectory } from "./device-storage.js";
import { applyDeviceRecovery, saveDeviceBackup, stageDeviceRecovery } from "./device-recovery.js";
import { checkIntegrity, exportChats, importChats, MAX_BACKUP_BYTES } from "./chat-portability.js";
import { MemoryService } from "./memory-service.js";
import { ContextEngine } from "./context-engine.js";
import { LocalAgentService } from "./local-agent-service.js";
import { LocalChatTools } from "./local-chat-tools.js";
import { ChatService } from "./chat-service.js";
import { ConversationService } from "./conversation-service.js";
import type { ProviderAdapter } from "./provider-adapter.js";
import type { AccountState, ChatUpdate, Result } from "../shared/api.js";

const currentDirectory = dirname(fileURLToPath(import.meta.url));
const smoke = process.argv.includes("--pic-smoke-test");
const smokeDir = smoke ? mkdtempSync(join(tmpdir(), "pic-smoke-")) : undefined;
const smokeWorkspace = smoke ? mkdtempSync(join(tmpdir(),"pic-smoke-workspace-")) : undefined;
const legacyUserData = app.getPath("userData");
if (smokeDir) app.setPath("userData",smokeDir);
else if (process.platform === "win32") {
  const configured = process.env.LOCALAPPDATA;
  const root = configured && isAbsolute(configured) ? configured : join(homedir(),"AppData","Local");
  app.setPath("userData",join(root,"Personal Infinite Chat"));
}
let database: PicDatabase | undefined;
let accounts: AccountService | undefined;
let chat: ChatService | undefined;
let localAgent: LocalAgentService | undefined;
let conversations: ConversationService | undefined;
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

async function syncPlanAccounts(result:Result<AccountState>):Promise<Result<AccountState>> {
  if(!result.ok || !database) return result;
  try {
    const transaction=database.transaction(()=>{
      database!.prepare("UPDATE provider_accounts SET status='disconnected' WHERE local_profile_id=? AND provider='chatgpt-plan'")
        .run("local-default");
      for(const profile of result.value.profiles) {
        if(profile.pending) continue;
        const existing=database!.prepare("SELECT id,local_profile_id,provider FROM provider_accounts WHERE id=?")
          .get(profile.id) as {id:string;local_profile_id:string;provider:string}|undefined;
        if(existing && (existing.local_profile_id!=="local-default" || existing.provider!=="chatgpt-plan"))
          throw Object.assign(new Error("provider_account_conflict"),{code:"provider_account_conflict"});
        const now=new Date().toISOString();
        const metadata=JSON.stringify({sharing:profile.sharing,identityLabel:profile.identityLabel});
        const providerStatus=profile.status==="connected"?"connected":profile.status==="reauth_required"?"reauth_required":"disconnected";
        if(existing) {
          database!.prepare("UPDATE provider_accounts SET label=?,provider_subject=?,status=?,metadata_json=?,updated_at=? WHERE id=?")
            .run(profile.label,profile.id,providerStatus,metadata,now,profile.id);
        } else {
          database!.prepare(`INSERT INTO provider_accounts(
            id,local_profile_id,provider,label,provider_subject,status,metadata_json,created_at,updated_at
          ) VALUES(?,'local-default','chatgpt-plan',?,?,?,?,?,?)`)
            .run(profile.id,profile.label,profile.id,providerStatus,metadata,now,now);
        }
      }
    });
    transaction.immediate();
    return result;
  } catch(error) { return failure(error); }
}
function registerData(channel:string,handler:(event:IpcMainInvokeEvent,...args:unknown[])=>unknown):void {
  ipcMain.handle(channel,async(event,...args)=>{
    try { guard(event); return {ok:true,value:await handler(event,...args)}; }
    catch(error) { return failure(error); }
  });
}

async function outsideUserData(path: string): Promise<void> {
  const directory = await realpath(dirname(path));
  const root = await realpath(app.getPath("userData"));
  const distance = relative(root,directory);
  if (!distance || (!isAbsolute(distance) && distance !== ".." && !distance.startsWith(".."+sep)))
    throw {code:"device_backup_invalid"};
}

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1440, height: 920, minWidth: 960, minHeight: 640,
    title: "Personal Infinite Chat", show: !smoke, autoHideMenuBar: true,
    backgroundColor: "#101114",
    webPreferences: {
      preload: join(currentDirectory, "../preload/index.cjs"),
      contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true,
      devTools: !app.isPackaged && !smoke
    }
  });
  window = win;
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (event, url) => { if (!trusted(url)) event.preventDefault(); });
  win.webContents.on("will-attach-webview", event => event.preventDefault());
  win.on("closed", () => { localAgent?.close(); accounts?.close(); if (window === win) window = null; });
  return win;
}

if (!smoke && !app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => { if (window) { if (window.isMinimized()) window.restore(); window.focus(); } });
  app.whenReady().then(async () => {
    // SIWC and the Responses SDK use global fetch. Route it through Chromium so
    // Windows system proxy, PAC/WPAD and authenticated proxy settings are honored.
    await installSystemNetworkFetch(
      () => session.defaultSession.setProxy({ mode: "system" }),
      net.fetch.bind(net) as typeof fetch
    );
    session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
    if (app.isPackaged) session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      if (details.resourceType === "mainFrame" && trusted(details.url)) {
        callback({ responseHeaders: { ...details.responseHeaders,
          "Content-Security-Policy": ["default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; base-uri 'none'; frame-src 'none'; form-action 'none'"] } });
      } else callback({ responseHeaders: details.responseHeaders });
    });
    const userData = join(app.getPath("userData"),"device-data");
    await prepareDeviceDirectory(userData,smoke || process.platform !== "win32" ? null : legacyUserData,async () => {
      const choice = await dialog.showMessageBox({
        type:"question",buttons:["Migrate / 迁移","Start separately / 独立开始"],defaultId:1,cancelId:1,
        title:"Move PIC data to local device storage / 将 PIC 数据移至设备本地",
        message:"Copy this device’s previous PIC data into local storage? / 将此设备的旧版 PIC 数据复制到本机存储？",
        detail:"Only migrate if you recognize the previous data on this device. The original files are kept. / 只在确认旧数据属于此设备时迁移，原文件会保留。"
      });
      return choice.response === 0;
    });
    applyDeviceRecovery(userData);
    database = openDatabase(join(userData, "pic.sqlite"));
    getOrCreateDefaultProfile(database);
    const encryption = makeCredentialEncryption(safeStorage);
    const signInBrowser = new SignInBrowser(url => shell.openExternal(url),url => clipboard.writeText(url),state => {
      if (window && !window.isDestroyed() && trusted(window.webContents.getURL()))
        window.webContents.send("pic:sign-in-browser",state);
    });
    app.on("before-quit",()=>signInBrowser.cancel());
    accounts = new AccountService(createChatGPT({
      appName: "Personal Infinite Chat", appId: "personal-infinite-chat",
      redirectPort: 0, storageDir: join(userData, "siwc"),
      credentialEncryption: encryption, sendHostId: true,
      openBrowser: url => signInBrowser.open(url)
    }));
    conversations = new ConversationService(database,"local-default");
    conversations.recoverInterrupted();
    const smokeAdapter: ProviderAdapter = {
      chatModels: async () => ({ok:true,value:[{slug:"smoke-model",displayName:"Smoke model"}]}),
      streamChat: async ({onDelta,input}) => {
        if (input.at(-1)?.content==="Propose an offline directory listing") {
          const text = ["```pic-local-tool",'{"tool":"pic_list_directory","arguments":{"relative_path":"."}}',"```"].join("\n");
          onDelta(text);
          return {ok:true,value:{text}};
        }
        if (input.at(-1)?.content.includes("Reviewed local tool output")) {
          const text = "Offline reviewed result received";
          onDelta(text);
          return {ok:true,value:{text}};
        }
        onDelta("Offline ");
        onDelta("reply");
        return {ok:true,value:{text:"Offline reply"}};
      }
    };
    const memory = new MemoryService(database,"local-default");
    chat = new ChatService(conversations, smoke ? smokeAdapter : accounts,
      new ContextEngine(database,"local-default",undefined,(id,prompt)=>memory.context(id,prompt)),memory);
    localAgent = new LocalAgentService(database,"local-default",async (approval,signal)=>{
      const parent = window;
      if (!parent || parent.isDestroyed()) return false;
      const command = approval.kind!=="write_file";
      const details = command ?
        `Working directory / 工作目录: ${approval.cwd}\n${approval.commandPreview}\n\nThe process has no OS sandbox and can access files outside the workspace. / 进程没有 OS 沙箱，可访问工作区以外的文件。` :
        `Target / 目标: ${approval.targetPath}\n${approval.overwrite ? "Overwrite / 覆盖" : "Create / 创建"} · ${approval.byteLength} bytes\n${approval.preview}`;
      const result = await dialog.showMessageBox(parent,{
        type:"warning",message:"Approve this local action? / 授权本次本机操作？",detail:details,
        buttons:["Cancel / 取消","Approve once / 仅授权本次"],defaultId:0,cancelId:0,signal,noLink:true
      });
      return result.response===1;
    },[app.getPath("userData"),legacyUserData]);
    const localChats = new LocalChatTools(localAgent,chat,conversations);
    const publishTo = (event: IpcMainInvokeEvent) => (update: ChatUpdate) => {
      if (!event.sender.isDestroyed() && trusted(event.sender.getURL())) event.sender.send("pic:chat:update",update);
    };
    ipcMain.handle("pic:get-status", event => {
      guard(event);
      return { ready: true, appVersion: app.getVersion(), schemaVersion: getSchemaVersion(database!) };
    });
    register("pic:accounts", async () => syncPlanAccounts(await accounts!.accounts()));
    register("pic:sign-in", (_e, mode, id) => signInBrowser.run(async () => syncPlanAccounts(await accounts!.signIn(mode,id))));
    register("pic:cancel-sign-in", () => {
      signInBrowser.cancel();
      return accounts!.cancelSignIn();
    });
    registerData("pic:copy-sign-in-link", () => signInBrowser.copy());
    register("pic:select-account", async (_e, id) => syncPlanAccounts(await accounts!.select(id)));
    register("pic:disconnect", async () => syncPlanAccounts(await accounts!.disconnect()));
    register("pic:models", () => accounts!.models());
    register("pic:test-response", (e, id, model) => accounts!.testResponse(id, model, delta => {
      if (!e.sender.isDestroyed()) e.sender.send("pic:delta", delta);
    }));
    register("pic:cancel-response", () => accounts!.cancelResponse());
    register("pic:manage-usage", async () => { await shell.openExternal(CHATGPT_USAGE_URL); return { ok: true, value: undefined }; });
    registerData("pic:providers", () => conversations!.providers());
    registerData("pic:conversations:list", (_e,status) => conversations!.list(status));
    registerData("pic:conversations:create", (_e, providerId, model, title) => conversations!.create(providerId,model,title));
    registerData("pic:conversations:open", (_e, id, before) => conversations!.page(id,before));
    registerData("pic:conversations:rename", (_e, id, title) => conversations!.rename(id,title));
    register("pic:conversations:archive", (_e, id) => (chat!.isActive(id) || localChats.active(id))
      ? {ok:false,code:"chat_busy"} : {ok:true,value:conversations!.archive(id)});
    register("pic:conversations:trash", (_e,id) => {
      if (chat!.isActive(id) || localChats.active(id)) return {ok:false,code:"chat_busy"};
      conversations!.trash(id);
      return {ok:true,value:undefined};
    });
    registerData("pic:conversations:restore", (_e,id) => conversations!.restore(id));
    registerData("pic:chat:concurrency", () => conversations!.concurrency());
    registerData("pic:chat:set-concurrency", (_e,limit) => conversations!.setConcurrency(limit));
    registerData("pic:data:export", async (_e,id) => {
      const destination = await dialog.showSaveDialog(window!, {
        title:"Export chat history / 导出聊天历史",
        defaultPath:id === undefined ? "pic-backup.json" : "pic-chat.json",
        filters:[{name:"PIC JSON",extensions:["json"]}]
      });
      if (destination.canceled || !destination.filePath) return false;
      await outsideUserData(destination.filePath);
      const content = exportChats(database!,conversations!,id);
      let staging: string | undefined;
      try {
        staging = await mkdtemp(join(dirname(destination.filePath),".pic-export-"));
        const temporary = join(staging,"backup.json");
        await writeFile(temporary,content,{encoding:"utf8",mode:0o600,flush:true});
        await rename(temporary,destination.filePath);
      } catch { throw {code:"chat_backup_io_failed"}; }
      finally { if (staging) await rm(staging,{recursive:true,force:true}).catch(()=>{}); }
      return true;
    });
    registerData("pic:data:import", async () => {
      const source = await dialog.showOpenDialog(window!, {
        title:"Import chat history / 导入聊天历史",properties:["openFile"],
        filters:[{name:"PIC JSON",extensions:["json"]}]
      });
      if (source.canceled || !source.filePaths[0]) return null;
      let content;
      try {
        const file = await openFile(source.filePaths[0],"r");
        try {
          const info = await file.stat();
          if (!info.isFile() || info.size > MAX_BACKUP_BYTES) throw {code:"chat_backup_too_large"};
          const bytes = Buffer.alloc(info.size+1);
          let length = 0;
          while (length < bytes.length) {
            const {bytesRead} = await file.read(bytes,length,bytes.length-length,length);
            if (!bytesRead) break;
            length += bytesRead;
          }
          if (length !== info.size || (await file.stat()).mtimeMs !== info.mtimeMs) throw {code:"chat_backup_io_failed"};
          content = bytes.toString("utf8",0,length);
        } finally { await file.close(); }
      } catch (error) {
        const result = failure(error);
        if (!result.ok && result.code === "chat_backup_too_large") throw error;
        throw {code:"chat_backup_io_failed"};
      }
      return importChats(database!,"local-default",content);
    });
    registerData("pic:data:save-device", async () => {
      const destination = await dialog.showSaveDialog(window!, {
        title:"Back up this device / 备份本机数据库",defaultPath:"pic-device-backup.sqlite",
        filters:[{name:"PIC SQLite backup",extensions:["sqlite"]}]
      });
      if (destination.canceled || !destination.filePath) return false;
      await outsideUserData(destination.filePath);
      await saveDeviceBackup(database!,userData,destination.filePath);
      return true;
    });
    registerData("pic:data:restore-device", async () => {
      const source = await dialog.showOpenDialog(window!, {
        title:"Restore this device / 恢复本机数据库",properties:["openFile"],
        filters:[{name:"PIC SQLite backup",extensions:["sqlite"]}]
      });
      if (source.canceled || !source.filePaths[0]) return false;
      await stageDeviceRecovery(userData,source.filePaths[0]);
      return true;
    });
    registerData("pic:data:integrity", () => checkIntegrity(database!,"local-default"));
    registerData("pic:memory:list", (_e,id,query,since) => memory.search(id,query,since));
    registerData("pic:memory:preferences", (_e,id) => memory.preferences(id));
    registerData("pic:memory:set-preferences", (_e,id,value) => memory.setPreferences(id,value));
    registerData("pic:memory:capture", (_e,id,messageId,kind,scope,importance) => memory.capture(id,messageId,kind,scope,importance));
    registerData("pic:memory:revise", (_e,id,memoryId,content) => memory.revise(id,memoryId,content));
    registerData("pic:memory:delete", (_e,id,memoryId) => memory.delete(id,memoryId));
    register("pic:chat:models", (_e, id) => chat!.models(id));
    register("pic:chat:send", (e,id,model,content,workspace) => localChats.send(id,model,content,workspace,publishTo(e)));
    registerData("pic:local:workspaces",()=>localAgent!.listWorkspaces());
    registerData("pic:local:add",async ()=>{
      const result = await dialog.showOpenDialog(window!,{
        title:"Authorize project directories / 授权项目目录",properties:["openDirectory","multiSelections"]
      });
      return result.canceled ? localAgent!.listWorkspaces() : localAgent!.addWorkspaces(result.filePaths);
    });
    registerData("pic:local:remove",(_e,id)=>localAgent!.removeWorkspace(id));
    registerData("pic:local:tools",()=>localAgent!.listTools());
    registerData("pic:local:action",(_e,id)=>localChats.action(id));
    registerData("pic:local:run",(e,id,proposal)=>localChats.run(id,proposal,publishTo(e)));
    registerData("pic:local:cancel",(_e,id)=>localChats.cancel(id));
    register("pic:local:continue",(e,id,proposal,model)=>localChats.continue(id,proposal,model,publishTo(e)));
    register("pic:chat:cancel", (_e, id) => chat!.cancel(id));
    registerData("pic:conversations:search", (_e, query, limit) => conversations!.search(query,typeof limit==="number"?limit:20));
    const win = createWindow();
    await win.loadURL(rendererUrl);
    if (smoke) {
      // No OAuth, network inference, or real user data in CI.
      const probe = "synthetic-pic-credential";
      const encrypted = await encryption.encrypt(probe);
      if (Buffer.from(encrypted).includes(Buffer.from(probe)) || await encryption.decrypt(encrypted) !== probe)
        throw new Error("DPAPI round-trip failed");
      const result = await win.webContents.executeJavaScript("window.pic.getStatus()");
      if (!result?.ready || result.schemaVersion !== LATEST_SCHEMA_VERSION) throw new Error("IPC/database startup failed");
      const state = await win.webContents.executeJavaScript(`(async () => {
        for (let i = 0; i < 20; i++) {
          const result = await window.pic.accounts();
          if (result.ok || result.code !== "connection_busy") return result;
          await new Promise(resolve => setTimeout(resolve, 100));
        }
        return {ok:false,code:"connection_busy"};
      })()`);
      if (!state?.ok || state.value.status !== "disconnected") throw new Error("DevKit startup failed");
      const provider = createProviderAccount(database,{localProfileId:"local-default",provider:"chatgpt-plan",label:"Smoke"});
      database.prepare("UPDATE provider_accounts SET status='connected' WHERE id=?").run(provider.id);
      const resultChat = await win.webContents.executeJavaScript(`(async () => {
        const created = await window.pic.createConversation(${JSON.stringify(provider.id)});
        if (!created.ok) return false;
        const id = created.value.conversation.id;
        const models = await window.pic.chatModels(id);
        if (!models.ok || models.value[0]?.slug !== "smoke-model") return false;
        let streaming = 0;
        const off = window.pic.onChatUpdate(update => {
          if (update.conversationId === id && update.messages.some(message => message.status === "streaming")) streaming++;
        });
        try {
          const sent = await window.pic.sendChat(id,"smoke-model","Offline prompt");
          const saved = await window.pic.openConversation(id);
          const messages = saved.ok ? saved.value.messages : [];
          return sent.ok && streaming === 2 && messages.length === 2 && messages[0].content === "Offline prompt" &&
            messages[1].content === "Offline reply" && messages[1].status === "complete";
        } finally { off(); }
      })()`);
      if (!resultChat) throw new Error("Packaged chat IPC and persistence failed");
      const smokeRoot = (await localAgent!.addWorkspaces([smokeWorkspace!]))[0]?.id;
      const resultAgent = await win.webContents.executeJavaScript(`(async () => {
        const created = await window.pic.createConversation(${JSON.stringify(provider.id)});
        if (!created.ok) return false;
        const id = created.value.conversation.id;
        const sent = await window.pic.sendChat(id,"smoke-model","Propose an offline directory listing",${JSON.stringify(smokeRoot)});
        const action = await window.pic.getLocalChatAction(id);
        if (!sent.ok || !action.ok || action.value?.state !== "ready") return false;
        const run = await window.pic.runLocalChatAction(id,action.value.proposalId);
        if (!run.ok || run.value.state !== "result") return false;
        const finished = await window.pic.continueLocalChat(id,action.value.proposalId,"smoke-model");
        const saved = await window.pic.openConversation(id);
        return finished.ok && saved.ok && saved.value.messages.some(message => message.role === "tool") &&
          saved.value.messages.at(-1)?.content === "Offline reviewed result received";
      })()`);
      if (!resultAgent) throw new Error("Packaged Local Agent proposal and result review failed");
      app.exit(0);
    }
  }).catch(() => { console.error("PIC startup or smoke test failed."); app.exit(1); });
}
app.on("before-quit", () => { localAgent?.close(); chat?.close(); accounts?.close(); database?.close(); });
app.on("window-all-closed", () => app.quit());
process.on("exit", () => {
  if (smokeWorkspace) { try { rmSync(smokeWorkspace,{recursive:true,force:true}); } catch {} }
  if (smokeDir) { try { database?.close(); } catch {} try { rmSync(smokeDir, { recursive: true, force: true }); } catch {} }
});
