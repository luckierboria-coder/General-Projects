const { app, BrowserWindow, Tray, Menu, ipcMain, dialog, shell, nativeImage, safeStorage, clipboard, desktopCapturer, screen } = require('electron');
const { spawn, spawnSync, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execFileAsync=promisify(execFile);
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const net = require('node:net');
const { checkForUpdate, downloadAndVerify, installUpdate } = require('./updater');
const { bridgeCategory, parseDiagnosticEvents, createReport } = require('./diagnostics');
const { createPeerNetwork } = require('./peer-network');
const { createLocalHttpController } = require('./local-http-controller');
const { createMaster, createAgent, endpoint, saveAtomic, certificateTrust } = require('./fleet');
const { createServiceRecovery } = require('./service-recovery');
const { readTunnelHealth } = require('./tunnel-health');
const { createCloudflareTunnel } = require('./cloudflare-tunnel');
const {extensionPath,prepareExtension,openExtensions}=require('./companion-setup');

const stableUserData = path.join(app.getPath('appData'), 'chatgpt-mcp-bridge');
app.setPath('userData', stableUserData);
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  });
}

app.setName('ChatGPT MCP Bridge');
app.setAppUserModelId('com.advertpreneur.mcpbridge');


let win = null;
let peerNetwork = null;
let tray = null;
let quitting = false;
let localProcess = null;
const windowsLocal = createLocalHttpController({
  log: message => addLog('local', message),
  changed: () => broadcastState()
});
let browserProcess = null;
let activeCompanionMode = false;
let metaProcess = null;
let recoveryTimer = null;
let quitCleanupStarted = false;
let sessionApiKey = '';
let logs = [];
let lastDiagnosticReport = null;
let updateCheckTimer = null;
let updateInitialTimer = null;
let updateState = {
  status: 'idle',
  currentVersion: app.getVersion(),
  latestVersion: null,
  available: false,
  progress: null,
  message: 'Updates have not been checked yet.',
  info: null,
  downloadedInstaller: null
};

const defaultSettings = {
  localTunnelId: '',
  browserTunnelId: '',
  metaTunnelId: '',
  rememberApiKey: true,
  roots: [],
  enableWrite: true,
  enableShell: true,
  fullShell: false,
  browserVision: true,
  browserCompanion: false,
  browserUsageStatistics: false,
  startLocalOnLaunch: false,
  startBrowserOnLaunch: false,
  startMetaOnLaunch: false,
  startAtLogin: false,
  customTunnelClient: '',
  automaticUpdateChecks: true
};

function healthUrlFile(kind) { return path.join(app.getPath('userData'), 'health-'+kind+'.url'); }
function companionControlDir() { return path.join(app.getPath('userData'), 'browser-companion'); }
function configPath() { return path.join(app.getPath('userData'), 'settings.json'); }
function keyPath() { return path.join(app.getPath('userData'), 'runtime-key.bin'); }
function rootsPath() { return path.join(app.getPath('userData'), 'local-roots.json'); }
function localPidPath() { return path.join(app.getPath('userData'), 'local-tunnel.pid'); }
function localServerPidPath() { return path.join(app.getPath('userData'), 'local-mcp-http.pid'); }
function localLogPath() { return path.join(app.getPath('userData'), 'local-tunnel.log'); }
function localServerLogPath() { return path.join(app.getPath('userData'), 'local-mcp-http.log'); }

function readPidFile(filePath) {
  if (process.platform !== 'linux') return 0;
  try {
    const pid = Number(fs.readFileSync(filePath, 'utf8').trim());
    return Number.isInteger(pid) && pid > 1 ? pid : 0;
  } catch {
    return 0;
  }
}

function readLocalPid() { return readPidFile(localPidPath()); }
function readLocalServerPid() { return readPidFile(localServerPidPath()); }

function pidAlive(pid) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    if(process.platform==='linux'){const stat=fs.readFileSync('/proc/'+pid+'/stat','utf8');if(stat.slice(stat.lastIndexOf(')')+2).startsWith('Z'))return false;}
    return true;
  } catch {
    return false;
  }
}

function isLocalRunning() {
  if (process.platform === 'win32') return windowsLocal.running();
  if (process.platform !== 'linux') return isRunning(localProcess);
  const tunnelPid = readLocalPid();
  const serverPid = readLocalServerPid();
  const tunnelAlive = pidAlive(tunnelPid);
  const serverAlive = pidAlive(serverPid);
  if (!tunnelAlive) {
    try { fs.unlinkSync(localPidPath()); } catch {}
  }
  if (!serverAlive) {
    try { fs.unlinkSync(localServerPidPath()); } catch {}
  }
  return tunnelAlive && serverAlive;
}

function getFreeLocalPort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.unref();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      probe.close(err => err ? reject(err) : resolve(port));
    });
  });
}

function waitForLocalPort(port, timeoutMs = 5000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const tryConnect = () => {
      const socket = net.createConnection({ host: '127.0.0.1', port });
      let settled = false;
      const retry = () => {
        if (settled) return;
        settled = true;
        socket.destroy();
        if (Date.now() - started >= timeoutMs) {
          reject(new Error(`Local MCP HTTP server did not open port ${port}.`));
        } else {
          setTimeout(tryConnect, 120);
        }
      };
      socket.once('connect', () => {
        if (settled) return;
        settled = true;
        socket.destroy();
        resolve();
      });
      socket.once('error', retry);
      socket.setTimeout(500, retry);
    };
    tryConnect();
  });
}

async function loadSettings() {
  try {
    const raw = await fsp.readFile(configPath(), 'utf8');
    return { ...defaultSettings, ...JSON.parse(raw) };
  } catch { return { ...defaultSettings }; }
}

async function loadSavedApiKey() {
  if (sessionApiKey) return sessionApiKey;
  try {
    const encrypted = await fsp.readFile(keyPath());
    if (!safeStorage.isEncryptionAvailable()) return '';
    return safeStorage.decryptString(encrypted);
  } catch { return ''; }
}

async function storeApiKey(key, remember) {
  // Saving unrelated settings must not erase an encrypted key when the
  // desktop keyring is temporarily locked or unavailable.
  if (remember && !key) return;
  if (!remember) {
    sessionApiKey = key || '';
    try { await fsp.unlink(keyPath()); } catch (error) { if(error.code!=='ENOENT')throw error; }
    return;
  }
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Secure OS credential encryption is not available. Enable your system keyring or disable “Remember API key”.');
  const encrypted=safeStorage.encryptString(key);
  const tmp=keyPath()+'.'+process.pid+'.tmp';
  try{
    await fsp.writeFile(tmp,encrypted,{mode:0o600});
    await fsp.rename(tmp,keyPath());
    sessionApiKey=key;
  }finally{await fsp.unlink(tmp).catch(()=>{});}
}

function redact(text) {
  return String(text || '').replace(/sk-[A-Za-z0-9_\-]{10,}/g, 'sk-***');
}

function bridgeDiagnosticFile() { return path.join(app.getPath('userData'), 'diagnostics.jsonl'); }
function metaDiagnosticFile() {
  const roaming = process.env.APPDATA || app.getPath('appData');
  return path.join(roaming, 'com.advertpreneur.metamanager', 'diagnostics.jsonl');
}
async function readDiagnosticHistory(filePath) {
  try {
    const stat = await fsp.stat(filePath);
    if (stat.size > 128 * 1024) return [];
    return parseDiagnosticEvents(await fsp.readFile(filePath, 'utf8'));
  } catch { return []; }
}
async function buildSharedDiagnostics() {
  const [bridgeEvents, metaEvents] = await Promise.all([
    readDiagnosticHistory(bridgeDiagnosticFile()),
    readDiagnosticHistory(metaDiagnosticFile())
  ]);
  let mcpOnline = false;
  try {
    const response = await fetch('http://127.0.0.1:38939/health', { signal: AbortSignal.timeout(2500) });
    const body = await response.json();
    mcpOnline = response.ok && body?.ok === true && body?.service === 'meta-manager-mcp';
  } catch { /* Offline is included as a status, not an exception payload. */ }
  return createReport({ bridgeVersion: app.getVersion(), platform: process.platform, mcpOnline, bridgeEvents, metaEvents });
}
function addLog(source, data) {
  const kind = bridgeCategory(data);
  if (kind) {
    const event = { source: 'mcp-bridge', component: ['local','browser','meta','updater'].includes(source) ? source : 'app',
      kind, at: new Date().toISOString() };
    const record = JSON.stringify(event) + String.fromCharCode(10);
    fsp.mkdir(app.getPath('userData'), { recursive: true })
      .then(async () => {
        const file = bridgeDiagnosticFile();
        if (await fsp.stat(file).then(x => x.size > 64 * 1024).catch(() => false)) await fsp.writeFile(file, '');
        await fsp.appendFile(file, record, { mode: 0o600 });
      }).catch(() => { /* A log failure never breaks the app. */ });
  }
  const line = `[${new Date().toLocaleTimeString()}] [${source}] ${redact(String(data).trimEnd())}`;
  logs.push(line);
  if (logs.length > 800) logs = logs.slice(-800);
  win?.webContents.send('log:update', line);
}

function isRunning(child) { return Boolean(child && child.exitCode === null && child.signalCode === null && !child.killed); }

async function getPublicState() {
  const settings = await loadSettings();
  const apiKey = await loadSavedApiKey();
  return {
    settings: { ...settings, apiKey: apiKey ? '********' : '' },
    hasApiKey: Boolean(apiKey),
    localRunning: isLocalRunning(),
    browserRunning: isRunning(browserProcess),
    metaRunning: isRunning(metaProcess),
    logs: logs.slice(-200),
    tunnelClientPath: resolveTunnelClient(false) || '',
    platform: process.platform,
    appVersion: app.getVersion(),
    serviceRecovery: recovery.snapshot(),
    update: updateState
  };
}


function emitUpdateState() {
  win?.webContents.send('update:state', updateState);
  broadcastState();
}

function setUpdateState(patch) {
  updateState = { ...updateState, ...patch };
  emitUpdateState();
}

async function performUpdateCheck({ silent = false } = {}) {
  if (updateState.status === 'checking' || updateState.status === 'downloading' || updateState.status === 'installing') {
    return updateState;
  }
  setUpdateState({
    status: 'checking',
    currentVersion: app.getVersion(),
    progress: null,
    message: silent ? 'Checking for updates…' : 'Checking GitHub Releases…'
  });
  try {
    const info = await checkForUpdate(app.getVersion(), process.platform, process.arch);
    if (info.available) {
      setUpdateState({
        status: 'available',
        latestVersion: info.latestVersion,
        available: true,
        info,
        downloadedInstaller: null,
        message: `MCP Bridge ${info.latestVersion} is available.`
      });
    } else {
      setUpdateState({
        status: 'up-to-date',
        latestVersion: info.latestVersion || app.getVersion(),
        available: false,
        info,
        progress: null,
        message: `MCP Bridge ${app.getVersion()} is up to date.`
      });
    }
  } catch (error) {
    setUpdateState({
      status: 'error',
      progress: null,
      message: `Update check failed: ${error.message}`
    });
  }
  return updateState;
}

async function performUpdateDownload() {
  const info = updateState.info;
  if (!info?.available) throw new Error('No update is currently available.');
  if (!info.asset) throw new Error('No compatible installer was published for this operating system.');
  setUpdateState({
    status: 'downloading',
    progress: { received: 0, total: info.asset.size || 0, percent: 0 },
    message: `Downloading ${info.asset.name}…`
  });

  try {
    const updatesDir = path.join(app.getPath('userData'), 'updates');
    const result = await downloadAndVerify(info, updatesDir, progress => {
      updateState = {
        ...updateState,
        status: 'downloading',
        progress,
        message: progress.percent == null
          ? 'Downloading update…'
          : `Downloading update… ${progress.percent}%`
      };
      win?.webContents.send('update:state', updateState);
    });
    setUpdateState({
      status: 'ready',
      progress: { ...updateState.progress, percent: 100 },
      downloadedInstaller: result.installerPath,
      message: `Update ${info.latestVersion} is downloaded and verified.`
    });
  } catch (error) {
    setUpdateState({
      status: 'error',
      progress: null,
      downloadedInstaller: null,
      message: `Update download failed: ${error.message}`
    });
  }
  return updateState;
}

async function performUpdateInstall() {
  if (!updateState.downloadedInstaller) throw new Error('Download the update first.');
  setUpdateState({ status: 'installing', message: 'Launching the verified installer…' });
  try {
    installUpdate(process.platform, updateState.downloadedInstaller);
    addLog('updater', `Launching update installer for ${updateState.latestVersion || 'new version'}.`);
    setTimeout(() => {
      quitting = true;
      app.quit();
    }, 700);
    return { ok: true };
  } catch (error) {
    setUpdateState({ status: 'error', message: `Could not launch installer: ${error.message}` });
    throw error;
  }
}

// Fleet is explicitly enabled on each PC. No public administration API, remote shell or silent installation.
let fleetMaster = null, fleetAgent = null, fleetMode = 'off', fleetStatus = 'disabled';
let fleetConfigQueue = Promise.resolve();
let fleetCloudflare = null, fleetOrigin = null;
const fleetFile = name => path.join(app.getPath('userData'), 'fleet-' + name + '.json');
async function readFleet(name, fallback) {
  try { return JSON.parse(await fsp.readFile(fleetFile(name), 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return fallback; throw e; }
}
async function fleetSnapshot() {
  return { version: app.getVersion(), platform: process.platform,
    services: { local: isLocalRunning(), browser: isRunning(browserProcess), meta: isRunning(metaProcess) },
    events: await readDiagnosticHistory(bridgeDiagnosticFile()), metaEvents: await readDiagnosticHistory(metaDiagnosticFile()) };
}
async function fleetUpdate(command) {
  if (app.getVersion() === command.version) return 'no-update';
  if (['checking','downloading','installing'].includes(updateState.status)) return 'failed';
  if (updateState.status === 'ready' && updateState.latestVersion === command.version && updateState.downloadedInstaller) return 'ready';
  const state = await performUpdateCheck({ silent: true });
  if (state.status === 'error') return 'failed';
  if (!state.available) return 'no-update';
  if (state.latestVersion !== command.version) return 'version-mismatch';
  if (command.action === 'check') return 'checked';
  const downloaded = await performUpdateDownload();
  return downloaded.status === 'ready' ? 'ready' : 'failed';
}
async function stopFleet() {
  if(fleetCloudflare)await fleetCloudflare.stop();
  fleetCloudflare=null;fleetOrigin=null;
  fleetAgent?.stop(); fleetAgent = null;
  if (fleetMaster) await fleetMaster.close();
  fleetMaster = null; fleetMode = 'off'; fleetStatus = 'disabled';
}
async function activateFleet(config) {
  await stopFleet();
  if (config.mode === 'master') {
    const tls=config.transport==='direct' ? {cert:await fsp.readFile(config.certPath),key:await fsp.readFile(config.keyPath)} : null;
    fleetMaster = await createMaster({file:fleetFile('registry'),port:39182,tls,cloudflare:config.transport==='cloudflare'});
    fleetMode = 'master'; fleetStatus = 'listening';
    try {
      if(config.transport==='cloudflare'){
        const executable=path.join(app.isPackaged?process.resourcesPath:path.join(app.getAppPath(),'vendor'),'cloudflared',process.platform==='win32'?'cloudflared.exe':'cloudflared');
        await fsp.access(executable);
        if(!safeStorage.isEncryptionAvailable() || (process.platform==='linux'&&safeStorage.getSelectedStorageBackend?.()==='basic_text'))throw Error('OS credential encryption unavailable.');
        const token=safeStorage.decryptString(Buffer.from(config.encryptedTunnelToken,'base64'));
        fleetOrigin=endpoint(config.origin);
        fleetCloudflare=createCloudflareTunnel({executable,token,onStatus:status=>{fleetStatus=status;}});
        fleetCloudflare.start();
      }
    }catch(e){await stopFleet();throw e;}
  } else if (config.mode === 'agent') {
    if (!safeStorage.isEncryptionAvailable() || (process.platform === 'linux' && safeStorage.getSelectedStorageBackend?.() === 'basic_text')) throw Error('OS credential encryption is unavailable.');
    const token = safeStorage.decryptString(Buffer.from(config.encryptedToken,'base64'));
    fleetAgent = createAgent({origin:config.origin,token,policy:config.policy,certificate:config.certificate||null,snapshot:fleetSnapshot,handleUpdate:fleetUpdate,
      loadAck:()=>readFleet('ack',null),saveAck:ack=>saveAtomic(fleetFile('ack'),ack),onStatus:status=>{fleetStatus=status;}});
    fleetMode = 'agent'; fleetStatus = 'connecting'; fleetAgent.start();
  }
}
function fleetState() { return {mode:fleetMode,status:fleetStatus,port:fleetMaster?.port || null,directTls:fleetMaster?.directTls||false,cloudflare:Boolean(fleetCloudflare),origin:fleetOrigin,devices:fleetMaster?.list() || []}; }
ipcMain.handle('fleet:state', () => fleetState());
ipcMain.handle('fleet:configure', (_e, input) => {
  const work = fleetConfigQueue.then(async()=>{
    if (!['off','master','agent'].includes(input?.mode)) throw Error('Invalid fleet mode.');
    let config={mode:input.mode};
    if(input.mode==='master'){
      if(!['loopback','direct','cloudflare'].includes(input.transport))throw Error('Invalid master transport.');
      config={mode:'master',transport:input.transport};
      if(input.transport==='cloudflare'){
        if(!safeStorage.isEncryptionAvailable() || (process.platform==='linux'&&safeStorage.getSelectedStorageBackend?.()==='basic_text'))throw Error('OS credential encryption unavailable.');
        if(typeof input.tunnelToken!=='string'||!/^[-_A-Za-z0-9+/=]{20,4096}$/.test(input.tunnelToken))throw Error('Invalid Cloudflare tunnel token.');
        config.origin=endpoint(input.masterOrigin);config.encryptedTunnelToken=safeStorage.encryptString(input.tunnelToken).toString('base64');
      }
      if(input.transport==='direct'){
        if(!path.isAbsolute(input.certPath||'')||!path.isAbsolute(input.keyPath||''))throw Error('Provide absolute TLS certificate and key paths.');
        config.certPath=input.certPath;config.keyPath=input.keyPath;
      }
    }
    if (input.mode==='agent') {
      if (!/^[a-f0-9]{64}$/.test(input.token||'') || !['notify','download'].includes(input.policy)) throw Error('Invalid device token or policy.');
      if (!safeStorage.isEncryptionAvailable() || (process.platform === 'linux' && safeStorage.getSelectedStorageBackend?.() === 'basic_text')) throw Error('OS credential encryption is unavailable.');
      config={mode:'agent',origin:endpoint(input.origin),policy:input.policy,encryptedToken:safeStorage.encryptString(input.token).toString('base64')};
      if(input.caPath){
        if(!path.isAbsolute(input.caPath))throw Error('Provide the absolute path to the public certificate.');
        const stat=await fsp.stat(input.caPath);if(stat.size>65536)throw Error('Certificate file too large.');
        config.certificate=certificateTrust(await fsp.readFile(input.caPath,'utf8')).pem;
      }
    }
    await stopFleet();
    await fsp.rm(fleetFile('ack'),{force:true});
    await activateFleet(config);
    try {await saveAtomic(fleetFile('config'),config);} catch(e){await stopFleet();throw e;}
    return fleetState();
  });
  fleetConfigQueue=work.catch(()=>{});return work;
});
ipcMain.handle('fleet:enroll', async (_e,name)=>{
  if (!fleetMaster) throw Error('Enable Master mode first.');
  const enrolled=await fleetMaster.enroll(name);
  clipboard.writeText(enrolled.token);
  return {id:enrolled.id,copied:true};
});
// Administrator provisions each authorized company PC separately. The public installer carries no shared secret.
ipcMain.handle('fleet:provision',async(_e,name)=>{
  if(!fleetMaster||!fleetOrigin)throw Error('Configure Cloudflare master mode first.');
  const result=await dialog.showSaveDialog(win,{title:'Save private managed-device enrollment',defaultPath:'fleet-enrollment.json',filters:[{name:'Enrollment JSON',extensions:['json']}]});
  if(result.canceled||!result.filePath)return {canceled:true};
  const enrolled=await fleetMaster.enroll(name);
  try{
    await fsp.writeFile(result.filePath,JSON.stringify({schema:1,origin:fleetOrigin,token:enrolled.token,policy:'download'},null,2),{mode:0o600,flag:'wx'});
  }catch(e){await fleetMaster.revoke(enrolled.id);throw e;}
  return {id:enrolled.id,saved:true};
});
async function provisionFleetFromFile(file){
  if(!path.isAbsolute(file))throw Error('Enrollment path must be absolute.');
  const stat=await fsp.stat(file);if(!stat.isFile()||stat.size>16384)throw Error('Invalid enrollment file.');
  const data=JSON.parse(await fsp.readFile(file,'utf8'));
  if(data.schema!==1||!/^([a-f0-9]{64})$/.test(data.token||'')||data.policy!=='download')throw Error('Invalid enrollment file.');
  if(!safeStorage.isEncryptionAvailable()||(process.platform==='linux'&&safeStorage.getSelectedStorageBackend?.()==='basic_text'))throw Error('OS credential encryption unavailable.');
  if((await readFleet('config',{mode:'off'})).mode!=='off')throw Error('Disable existing fleet configuration before provisioning.');
  const config={mode:'agent',origin:endpoint(data.origin),policy:'download',encryptedToken:safeStorage.encryptString(data.token).toString('base64')};
  await saveAtomic(fleetFile('config'),config);
  try{await activateFleet(config);}catch(e){await saveAtomic(fleetFile('config'),{mode:'off'});throw e;}
  // Leave the admin-provided source file intact; administrator securely removes it after successful enrollment.
}
ipcMain.handle('fleet:import',async()=>{
  const result=await dialog.showOpenDialog(win,{title:'Import authorized company enrollment',properties:['openFile'],filters:[{name:'Enrollment JSON',extensions:['json']}]});
  if(result.canceled||!result.filePaths[0])return {canceled:true};
  await provisionFleetFromFile(result.filePaths[0]);return fleetState();
});
ipcMain.handle('fleet:revoke', async (_e,id)=>{
  if (!fleetMaster) throw Error('Enable Master mode first.');
  await fleetMaster.revoke(id);return fleetState();
});
ipcMain.handle('fleet:latest',async (_e,id,action)=>{
  if(!fleetMaster)throw Error('Enable Master mode first.');
  const release=await checkForUpdate(app.getVersion(),process.platform,process.arch);
  if(!/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(release.latestVersion))throw Error('No valid stable release found.');
  if(id==='all')return fleetMaster.queueAll(release.latestVersion,action);
  await fleetMaster.queue(id,release.latestVersion,action);return {queued:1,skipped:0};
});
ipcMain.handle('fleet:queue', async (_e,id,target,action)=>{
  if (!fleetMaster) throw Error('Enable Master mode first.');
  await fleetMaster.queue(id,target,action);return fleetState();
});

function scheduleUpdateChecks() {
  if (updateInitialTimer) {
    clearTimeout(updateInitialTimer);
    updateInitialTimer = null;
  }
  if (updateCheckTimer) {
    clearInterval(updateCheckTimer);
    updateCheckTimer = null;
  }
  loadSettings().then(settings => {
    if (!settings.automaticUpdateChecks) return;
    updateInitialTimer = setTimeout(() => {
      updateInitialTimer = null;
      performUpdateCheck({ silent: true });
    }, 15000);
    updateCheckTimer = setInterval(() => performUpdateCheck({ silent: true }), 6 * 60 * 60 * 1000);
  }).catch(() => {});
}

async function broadcastState() {
  win?.webContents.send('state:update', await getPublicState());
  refreshTrayMenu();
}

function resolveTunnelClient(logFailure = true) {
  const candidates = [];
  try {
    const settings = fs.existsSync(configPath()) ? JSON.parse(fs.readFileSync(configPath(), 'utf8')) : {};
    if (settings.customTunnelClient) candidates.push(settings.customTunnelClient);
  } catch {}

  const exe = process.platform === 'win32' ? 'tunnel-client.exe' : 'tunnel-client';
  if (app.isPackaged) candidates.push(path.join(process.resourcesPath, 'tunnel-client', exe));
  candidates.push(path.join(app.getAppPath(), 'vendor', 'tunnel-client', exe));

  for (const p of candidates) if (p && fs.existsSync(p)) return p;
  const which = process.platform === 'win32'
    ? spawnSync('where', ['tunnel-client'], { encoding: 'utf8' })
    : spawnSync('which', ['tunnel-client'], { encoding: 'utf8' });
  if (which.status === 0) return which.stdout.trim().split(/\r?\n/)[0];
  if (logFailure) addLog('app', 'tunnel-client not found. Install/build it or choose a custom tunnel-client executable in Settings.');
  return '';
}

function quoteCommandArg(value) {
  let s = String(value);
  // tunnel-client tokenizes mcp.command using POSIX-style escaping even on Windows.
  // Raw backslashes in paths such as C:\\Program Files\\... are therefore
  // consumed as escape characters. Forward slashes are valid Windows path
  // separators and survive the tokenizer.
  if (process.platform === 'win32') {
    s = s.replace(/\\/g, '/');
    return `"${s.replace(/"/g, '\\"')}"`;
  }
  return `'${s.replace(/'/g, `'"'"'`)}'`;
}

async function writeRootsConfig(settings) {
  const roots = {};
  for (const item of settings.roots || []) {
    if (!item?.path) continue;
    let realPath;
    try {
      realPath = await fsp.realpath(item.path);
      await fsp.access(realPath, fs.constants.R_OK);
    } catch (error) {
      throw new Error(`Folder is not accessible: ${item.path}. Check that the drive is mounted and your user has permission.`);
    }
    const name = String(item.name || path.basename(realPath) || 'root').replace(/[^a-zA-Z0-9_-]/g, '_');
    roots[name] = { path: realPath, mode: item.mode === 'read-only' ? 'read-only' : 'read-write' };
  }
  if (!Object.keys(roots).length) throw new Error('Add at least one local folder first.');
  await fsp.writeFile(rootsPath(), JSON.stringify({ roots }, null, 2), { mode: 0o600 });
  return rootsPath();
}


function parseLsblkMounts() {
  if (process.platform !== 'linux') return [];
  const result = spawnSync('lsblk', ['--json', '--bytes', '--output', 'NAME,LABEL,UUID,SIZE,FSTYPE,TYPE,MOUNTPOINTS'], {
    encoding: 'utf8',
    windowsHide: true
  });
  if (result.status !== 0 || !result.stdout) return [];
  try {
    const data = JSON.parse(result.stdout);
    const found = [];
    const walk = (items = []) => {
      for (const item of items) {
        const mounts = Array.isArray(item.mountpoints) ? item.mountpoints.filter(Boolean) : [];
        for (const mountPath of mounts) {
          if (!/^\/(mnt|media|run\/media)(\/|$)/.test(mountPath)) continue;
          found.push({
            id: item.uuid || item.name || mountPath,
            name: item.label || item.name || path.basename(mountPath),
            label: item.label || '',
            uuid: item.uuid || '',
            path: mountPath,
            size: Number(item.size || 0),
            filesystem: item.fstype || '',
            type: item.type || ''
          });
        }
        if (Array.isArray(item.children)) walk(item.children);
      }
    };
    walk(data.blockdevices || []);
    return found;
  } catch {
    return [];
  }
}

async function discoverMountedDrives() {
  const candidates = parseLsblkMounts();
  const unique = new Map();
  for (const item of candidates) {
    try {
      const realPath = await fsp.realpath(item.path);
      await fsp.access(realPath, fs.constants.R_OK);
      const stat = await fsp.stat(realPath);
      if (!stat.isDirectory()) continue;
      unique.set(realPath, { ...item, path: realPath, accessible: true });
    } catch {
      unique.set(item.path, { ...item, accessible: false });
    }
  }
  return [...unique.values()].sort((a, b) => a.name.localeCompare(b.name));
}

async function inspectFolder(folderPath) {
  const realPath = await fsp.realpath(folderPath);
  await fsp.access(realPath, fs.constants.R_OK);
  const stat = await fsp.stat(realPath);
  if (!stat.isDirectory()) throw new Error('Selected path is not a folder.');
  let writable = true;
  try { await fsp.access(realPath, fs.constants.W_OK); } catch { writable = false; }
  return { path: realPath, readable: true, writable };
}

function resolveNodeRuntime() {
  const exe = process.platform === 'win32' ? 'node.exe' : 'node';
  const candidates = [];
  if (app.isPackaged) candidates.push(path.join(process.resourcesPath, 'node-runtime', exe));
  candidates.push(path.join(app.getAppPath(), 'vendor', 'node-runtime', exe));

  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }

  const which = process.platform === 'win32'
    ? spawnSync('where', ['node'], { encoding: 'utf8' })
    : spawnSync('which', ['node'], { encoding: 'utf8' });
  if (which.status === 0) return which.stdout.trim().split(/\r?\n/)[0];

  throw new Error('Bundled Node runtime is missing.');
}

async function buildLocalCommand(settings) {
  await writeRootsConfig(settings);
  const nodeRuntime = resolveNodeRuntime();
  const serverPath = path.join(app.getAppPath(), 'bundled', 'local-mcp', 'server.js');
  return `${quoteCommandArg(nodeRuntime)} ${quoteCommandArg(serverPath)}`;
}

function buildBrowserCommand(settings) {
  const nodeRuntime = resolveNodeRuntime();
  const chromeScript = path.join(app.getAppPath(), 'node_modules', 'chrome-devtools-mcp', 'build', 'src', 'bin', 'chrome-devtools-mcp.js');
  const flags = ['--autoConnect'];
  if (settings.browserVision) flags.push('--experimentalVision');
  if (!settings.browserUsageStatistics) flags.push('--no-usage-statistics');
  return `${quoteCommandArg(nodeRuntime)} ${quoteCommandArg(chromeScript)} ${flags.join(' ')}`;
}

function buildMetaCommand() {
  const nodeRuntime = resolveNodeRuntime();
  const script = path.join(app.getAppPath(), 'bundled', 'meta-manager-proxy', 'server.js');
  if (!fs.existsSync(script)) throw new Error('Meta Manager MCP proxy is missing from the installer.');
  return `${quoteCommandArg(nodeRuntime)} ${quoteCommandArg(script)}`;
}

async function ensureMetaManagerOnline() {
  try {
    const res = await fetch('http://127.0.0.1:38939/health', { signal: AbortSignal.timeout(3500) });
    if (res.ok) return;
  } catch {}
  throw new Error('Start Meta Manager on this computer first. Its local MCP service must be online.');
}

const recovery = createServiceRecovery({
  running: kind => kind==='local'?isLocalRunning():kind==='browser'?isRunning(browserProcess):isRunning(metaProcess),
  start: startTunnelImpl,
  stop: stopTunnelImpl,
  health: kind=>readTunnelHealth(healthUrlFile(kind)),
  log: addLog
});
function startTunnel(kind) { return kind==='local'&&process.platform==='win32'?startTunnelImpl(kind):recovery.requestStart(kind); }
function stopTunnel(kind) { return kind==='local'&&process.platform==='win32'?stopTunnelImpl(kind):recovery.requestStop(kind); }

async function startTunnelImpl(kind) {
  const settings = await loadSettings();
  const apiKey = await loadSavedApiKey();
  if (!apiKey) throw new Error('Runtime API key is missing. Add it in Settings.');

  if (!['local', 'browser', 'meta'].includes(kind)) throw new Error('Unknown tunnel service.');
  const tunnelId = kind === 'local' ? settings.localTunnelId : kind === 'browser' ? settings.browserTunnelId : settings.metaTunnelId;
  if (!/^tunnel_[0-9a-f]{32}$/.test(tunnelId || '')) {
    throw new Error(`${kind === 'meta' ? 'Meta Manager' : kind === 'local' ? 'Local' : 'Web'} tunnel ID is missing or invalid.`);
  }
  const allIds = [settings.localTunnelId, settings.browserTunnelId, settings.metaTunnelId].filter(Boolean);
  if (new Set(allIds).size !== allIds.length) throw new Error('Every MCP service must use a different tunnel ID.');
  if (kind === 'local' && isLocalRunning()) return;
  if (kind === 'browser' && isRunning(browserProcess)) return;
  if (kind === 'meta' && isRunning(metaProcess)) return;
  if (kind === 'meta') await ensureMetaManagerOnline();

  await fsp.unlink(healthUrlFile(kind)).catch(()=>{});
  const tunnelClient = resolveTunnelClient();
  if (!tunnelClient) throw new Error('tunnel-client executable not found.');

  let mcpCommand = '';
  if (kind === 'local') {
    if (process.platform === 'linux' || process.platform === 'win32') await writeRootsConfig(settings);
    else mcpCommand = await buildLocalCommand(settings);
  } else if (kind === 'browser') {
    mcpCommand = buildBrowserCommand(settings);
  } else {
    // Direct localhost MCP transport works on Windows and Linux and requires no proxy process.
    mcpCommand = '';
  }

  const metaEndpoint = 'http://127.0.0.1:38939/mcp';
  const env = {
    ...process.env,
    CONTROL_PLANE_API_KEY: apiKey,
    CONTROL_PLANE_TUNNEL_ID: tunnelId,
    ...(kind === 'meta' ? { MCP_SERVER_URL: metaEndpoint } : (mcpCommand ? { MCP_COMMAND: mcpCommand } : {})),
    LOCAL_FOLDER_MCP_CONFIG: rootsPath(),
    BRIDGE_PEER_CONFIG: path.join(app.getPath('userData'), 'peer-network.json'),
    ENABLE_WRITE: settings.enableWrite ? 'true' : 'false',
    ENABLE_SHELL: settings.enableShell ? 'true' : 'false',
    FULL_SHELL: settings.fullShell ? 'true' : 'false',
    AP_COMPANION_CONTROL_DIR: kind === 'browser' && settings.browserCompanion === true ? companionControlDir() : '',
    CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS: settings.browserUsageStatistics ? '0' : '1'
  };

  if (kind === 'local' && process.platform === 'win32') {
    await windowsLocal.start({
      env, tunnelId, tunnelClient, nodeRuntime: resolveNodeRuntime(),
      serverPath: path.join(app.getAppPath(), 'bundled', 'local-mcp', 'server.js')
    });
    return;
  }

  if (kind === 'local' && process.platform === 'linux') {
    if (pidAlive(readLocalPid()) || pidAlive(readLocalServerPid())) await stopTunnelImpl('local');
    await fsp.mkdir(app.getPath('userData'), { recursive: true });

    const nodeRuntime = resolveNodeRuntime();
    const serverPath = path.join(app.getAppPath(), 'bundled', 'local-mcp', 'server.js');
    const port = await getFreeLocalPort();
    const serverEnv = {
      ...env,
      LOCAL_MCP_HTTP_PORT: String(port)
    };
    delete serverEnv.MCP_COMMAND;
    delete serverEnv.MCP_SERVER_URL;

    const serverLogFd = fs.openSync(localServerLogPath(), 'a', 0o600);
    const serverChild = spawn(nodeRuntime, [serverPath], {
      env: serverEnv,
      detached: true,
      windowsHide: true,
      stdio: ['ignore', serverLogFd, serverLogFd]
    });
    fs.closeSync(serverLogFd);
    serverChild.unref();
    await fsp.writeFile(localServerPidPath(), String(serverChild.pid), { mode: 0o600 });
    addLog(kind, `Starting Linux Local MCP HTTP server on 127.0.0.1:${port} (pid=${serverChild.pid}).`);
    addLog(kind, `Local MCP server log: ${localServerLogPath()}`);

    try {
      await waitForLocalPort(port, 5000);
    } catch (error) {
      try { process.kill(-serverChild.pid, 'SIGTERM'); } catch {}
      try { await fsp.unlink(localServerPidPath()); } catch {}
      throw error;
    }

    const serverUrl = `http://127.0.0.1:${port}/mcp`;
    const tunnelEnv = { ...env, MCP_SERVER_URL: serverUrl };
    delete tunnelEnv.MCP_COMMAND;

    const args = [
      'run',
      '--control-plane.tunnel-id', tunnelId,
      '--mcp.server-url', serverUrl,
      '--health.listen-addr', '127.0.0.1:0',
      '--health.url-file', healthUrlFile(kind)
    ];

    const tunnelLogFd = fs.openSync(localLogPath(), 'a', 0o600);
    const tunnelChild = spawn(tunnelClient, args, {
      env: tunnelEnv,
      detached: true,
      windowsHide: true,
      stdio: ['ignore', tunnelLogFd, tunnelLogFd]
    });
    fs.closeSync(tunnelLogFd);
    tunnelChild.unref();
    await fsp.writeFile(localPidPath(), String(tunnelChild.pid), { mode: 0o600 });
    localProcess = null;

    addLog(kind, `Starting Linux HTTP tunnel ${tunnelId} (pid=${tunnelChild.pid}).`);
    addLog(kind, `Tunnel target: ${serverUrl}`);
    addLog(kind, `Tunnel log: ${localLogPath()}`);

    setTimeout(() => {
      const tunnelAlive = pidAlive(tunnelChild.pid);
      const serverAlive = pidAlive(serverChild.pid);
      if (!tunnelAlive || !serverAlive) {
        if (!tunnelAlive) {
          try { fs.unlinkSync(localPidPath()); } catch {}
        }
        if (!serverAlive) {
          try { fs.unlinkSync(localServerPidPath()); } catch {}
        }
        addLog(kind, `Linux Local MCP startup failed (tunnel=${tunnelAlive ? 'up' : 'down'}, server=${serverAlive ? 'up' : 'down'}).`);
      } else {
        addLog(kind, 'Linux Local MCP is running over localhost HTTP.');
      }
      broadcastState();
    }, 1800);

    await broadcastState();
    return;
  }

  const args = [
    'run',
    '--control-plane.tunnel-id', tunnelId,
    ...(kind === 'meta'
      ? ['--mcp.server-url', 'http://127.0.0.1:38939/mcp']
      : ['--mcp.command', mcpCommand]),
    '--health.listen-addr', '127.0.0.1:0',
    '--health.url-file', healthUrlFile(kind)
  ];

  const child = spawn(tunnelClient, args, {
    env,
    detached: process.platform !== 'win32',
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe']
  });

  if (kind === 'local') localProcess = child;
  else if (kind === 'browser') { browserProcess = child; activeCompanionMode=Boolean(env.AP_COMPANION_CONTROL_DIR); }
  else metaProcess = child;

  addLog(kind, `Starting tunnel ${tunnelId}...`);
  child.stdout.on('data', d => addLog(kind, d));
  child.stderr.on('data', d => addLog(kind, d));
  child.on('error', e => addLog(kind, `ERROR: ${e.message}`));
  child.on('close', (code, signal) => {
    addLog(kind, `Stopped (code=${code}, signal=${signal || 'none'}).`);
    if (kind === 'local' && localProcess === child) localProcess = null;
    else if (kind === 'browser' && browserProcess === child) { browserProcess = null; activeCompanionMode=false; }
    else if (kind === 'meta' && metaProcess === child) metaProcess = null;
    broadcastState();
  });

  await broadcastState();
}

async function stopTunnelImpl(kind) {
  if (kind === 'local' && process.platform === 'win32') {
    await windowsLocal.stop();
    return;
  }
  if (kind === 'meta') {
    const child = metaProcess;
    if (!isRunning(child)) return;
    addLog('meta', 'Stopping Meta Manager MCP tunnel...');
    if (process.platform === 'win32') {
      await new Promise(resolve => {
        const killer = spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], { windowsHide: true });
        killer.once('close', resolve); killer.once('error', resolve);
      });
    } else {
      try { process.kill(-child.pid, 'SIGTERM'); }
      catch { try { child.kill('SIGTERM'); } catch {} }
    }
    if (metaProcess === child) metaProcess = null;
    await broadcastState();
    return;
  }
  if (kind === 'browser') {
    const child=browserProcess;
    if (!child || child.exitCode!==null) return;
    addLog(kind,'Stopping Web MCP process group...');
    const exit=new Promise(resolve=>{if(child.exitCode!==null)resolve();else child.once('close',resolve);});
    if(process.platform==='win32'){
      await new Promise(resolve=>{const killer=spawn('taskkill',['/pid',String(child.pid),'/t','/f'],{windowsHide:true});killer.once('close',resolve);killer.once('error',resolve);});
    }else{
      try{process.kill(-child.pid,'SIGTERM');}catch{try{child.kill('SIGTERM');}catch{}}
    }
    await Promise.race([exit,new Promise(r=>setTimeout(r,3000))]);
    if(child.exitCode===null&&process.platform!=='win32'){
      try{process.kill(-child.pid,'SIGKILL');}catch{}
      await Promise.race([exit,new Promise(r=>setTimeout(r,1000))]);
    }
    if(child.exitCode===null&&child.signalCode===null)throw Error('Web tunnel did not exit; refusing to start a duplicate.');
    if(browserProcess===child){browserProcess=null;activeCompanionMode=false;}
    await broadcastState();
    return;
  }
  if (kind === 'local' && process.platform === 'linux') {
    const tunnelPid = readLocalPid();
    const serverPid = readLocalServerPid();
    addLog(kind, `Stopping Linux Local MCP (tunnel pid=${tunnelPid || 'none'}, server pid=${serverPid || 'none'})...`);

    for (const pid of [tunnelPid, serverPid]) {
      if (!pidAlive(pid)) continue;
      try {
        process.kill(-pid, 'SIGTERM');
      } catch {
        try { process.kill(pid, 'SIGTERM'); } catch {}
      }
    }

    const deadline=Date.now()+4000;
    while([tunnelPid,serverPid].some(pidAlive)&&Date.now()<deadline)await new Promise(r=>setTimeout(r,100));
    if([tunnelPid,serverPid].some(pidAlive))throw Error('Local MCP did not stop; refusing to spawn duplicates.');
    try { await fsp.unlink(localPidPath()); } catch {}
    try { await fsp.unlink(localServerPidPath()); } catch {}
    await broadcastState();
    return;
  }

  const child = kind === 'local' ? localProcess : browserProcess;
  if (!isRunning(child)) return;
  addLog(kind, 'Stopping...');
  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], { windowsHide: true });
  } else {
    child.kill('SIGTERM');
  }
}

async function restartAll() {
  const settings = await loadSettings();
  const desired=recovery.snapshot();
  const localWas = isLocalRunning() || desired.local.wanted;
  const browserWas = isRunning(browserProcess) || desired.browser.wanted;
  const metaWas = isRunning(metaProcess) || desired.meta.wanted;
  await stopTunnel('local');
  await stopTunnel('browser');
  await stopTunnel('meta');
  await new Promise(r => setTimeout(r, 800));
  if (localWas) await startTunnel('local');
  if (browserWas) await startTunnel('browser');
  if (metaWas) await startTunnel('meta');
}

function refreshTrayMenu() {
  if (!tray) return;
  const localOn = isLocalRunning();
  const webOn = isRunning(browserProcess);
  const metaOn = isRunning(metaProcess);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open MCP Bridge', click: showWindow },
    { type: 'separator' },
    { label: localOn ? 'Stop Local MCP' : 'Start Local MCP', click: () => localOn ? stopTunnel('local') : startTunnel('local').catch(e => addLog('local', e.message)) },
    { label: webOn ? 'Stop Web MCP' : 'Start Web MCP', click: () => webOn ? stopTunnel('browser') : startTunnel('browser').catch(e => addLog('browser', e.message)) },
    { label: metaOn ? 'Stop Meta Manager MCP' : 'Start Meta Manager MCP', click: () => metaOn ? stopTunnel('meta') : startTunnel('meta').catch(e => addLog('meta', e.message)) },
    { label: 'Restart running services', enabled: localOn || webOn || metaOn, click: () => restartAll().catch(e => addLog('app', e.message)) },
    { type: 'separator' },
    { label: (peerNetwork?.list().controlAllowed ? 'REMOTE CONTROL ACTIVE · Revoke now' : 'Remote control: Off'),
      enabled: Boolean(peerNetwork?.list().controlAllowed),
      click: () => peerNetwork?.revokeControl().catch(e => addLog('peers', e.message)) },
    { label: peerNetwork?.list().sharingScreen ? 'SCREEN SHARING ACTIVE · Stop now' : 'Screen sharing: Off',
      enabled: Boolean(peerNetwork?.list().sharingScreen),
      click: () => peerNetwork?.setScreen(false).catch(e => addLog('peers', e.message)) },
    { type: 'separator' },
    {
      label: updateState.available
        ? `Update to ${updateState.latestVersion}`
        : 'Check for updates',
      click: () => {
        showWindow();
        performUpdateCheck().catch(e => addLog('updater', e.message));
      }
    },
    { type: 'separator' },
    { label: 'Quit', click: async () => {
      if (process.platform === 'linux') await stopTunnel('local');
      quitting = true;
      app.quit();
    } }
  ]));
}

function showWindow() {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }
}

async function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 640,
    minHeight: 540,
    backgroundColor: '#f5f7fb',
    show: false,
    title: 'MCP Bridge',
    icon: path.join(app.getAppPath(), 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  await win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.on('close', e => {
    if (!quitting) {
      e.preventDefault();
      win.minimize();
    }
  });
  win.once('ready-to-show', () => win.show());
}

function createTray() {
  const trayPath = path.join(
    app.getAppPath(),
    'assets',
    process.platform === 'win32' ? 'tray.ico' : 'tray.png'
  );
  tray = new Tray(nativeImage.createFromPath(trayPath));
  tray.setToolTip('ChatGPT MCP Bridge');
  tray.on('click', showWindow);
  tray.on('double-click', showWindow);
  refreshTrayMenu();
}

const gateway = require('./desktop-gateway').desktopGateway({
  runtime: resolveNodeRuntime,
  entry: path.join(__dirname, '..', 'gateway.mjs'),
  clipboard,
  audit: ({ operation, outcome }) => {
    if (win && !win.isDestroyed()) addLog('gateway', operation + ' ' + outcome);
  },
  changed: state => {
    if (win && !win.isDestroyed()) win.webContents.send('gateway:changed', state);
  }
});
const managePeers = require('./peer-approval').peerApproval({
  file: process.env.UAMB_REGISTRY_PATH,
  pin: process.env.UAMB_REGISTRY_SHA256,
  run: checkPeers,
  async choose() {
    const selection = await dialog.showOpenDialog(win, {
      title: '选择待审核注册表 / Review registry', properties: ['openFile'],
      filters: [{ name: 'Registry', extensions: ['json'] }]
    });
    if (!quitting && !selection.canceled) return selection.filePaths[0];
  },
  async confirm(file, digest) {
    const answer = await dialog.showMessageBox(win, {
      type: 'warning', defaultId: 0, cancelId: 0,
      buttons: ['取消 / Cancel', '本次运行批准 / Approve for session'],
      message: '已审核代码、依赖和完整参数？检查时将运行服务。\nReviewed code, dependencies and all arguments? Health checks execute these programs.',
      detail: '仅用于健康检查，将替换当前授权。仅入口文件有哈希保护。\nReplaces the health grant. Dependencies are not pinned.\n' + file + '\nSHA-256 ' + digest
    });
    return !quitting && answer.response === 1;
  }
});
async function checkPeers(mode, file, pin) {
  const env = {};
  for (const key of ['SystemRoot', 'PATH', 'HOME', 'USERPROFILE', 'TEMP', 'TMP', 'TMPDIR']) {
    if (process.env[key]) env[key] = process.env[key];
  }
  env.UAMB_REGISTRY_PATH = file;
  if (pin) env.UAMB_REGISTRY_SHA256 = pin;
  try {
    const script = mode === 'review' ? 'peer-review.mjs' : 'peer-health.mjs';
    const { stdout } = await execFileAsync(resolveNodeRuntime(), [path.join(__dirname, script)],
      { env, encoding: 'utf8', windowsHide: true, timeout: 20000, maxBuffer: 65536 });
    return JSON.parse(stdout);
  } catch {
    return { status: 'failed' };
  }
}
let choosingGatewayFolder = false;
const webSetup = require('./desktop-web').desktopWeb({
  runtime: resolveNodeRuntime,
  open: folder => shell.openPath(folder),
  async confirm(browser, file, node, root) {
    const answer = await dialog.showMessageBox(win, {
      type: 'question', defaultId: 0, cancelId: 0,
      buttons: ['取消 / Cancel', '注册 / Register'],
      message: '为当前用户注册 UAMB Web / Register UAMB Web for ' + browser,
      detail: '将更新本机通信配置和共享启动脚本，可能影响其他浏览器。扩展仍需手动加载。\nUpdates host registration and shared launcher across browsers. Load the extension manually.\n' +
        [file, node, root].join('\n')
    });
    return !quitting && answer.response === 1;
  }
});
function requireDashboard(event) {
  if (quitting || !win || event.senderFrame !== win.webContents.mainFrame ||
      event.senderFrame.url.split('#')[0] !== require('node:url').pathToFileURL(path.join(__dirname, 'renderer', 'index.html')).href) {
    throw Error('Unavailable');
  }
}
ipcMain.handle('web:setup', (event, action, browser) => {
  requireDashboard(event);
  return webSetup(action, browser);
});
ipcMain.handle('gateway:control', async (event, action, terminal, browse, checkJS, roots) => {
  requireDashboard(event);
  if (['health', 'review', 'choose', 'approve', 'revoke'].includes(action)) {
    return managePeers(action);
  }
  if (action === 'start' || action === 'sharetools') {
    if (choosingGatewayFolder || gateway.state().status !== 'stopped') throw Error('Gateway busy');
    choosingGatewayFolder = true;
    try {
      if (action === 'sharetools') {
        if (roots) throw Error('Tool sharing cannot satisfy strict Roots');
        const grant = await require('./tool-sharing').selectToolShare({
          async choose() {
            const chosen = await dialog.showOpenDialog(win, {
              title: '选择仅含待共享工具的注册表 / Select tools to share',
              properties: ['openFile'], filters: [{ name: 'Registry', extensions: ['json'] }]
            });
            if (!quitting && !chosen.canceled) return chosen.filePaths[0];
          },
          review: file => checkPeers('review', file),
          async confirm(file, digest, tools) {
            if (quitting) return false;
            const answer = await dialog.showMessageBox(win, {
              type: 'warning', defaultId: 0, cancelId: 0,
              buttons: ['取消 / Cancel', '共享这些工具 / Share these tools'],
              message: '令牌持有者可执行以下工具，可能产生写入或网络操作。请核对代码、依赖和参数。\nToken holders can run these tools, including their side effects. Review code, dependencies and arguments.',
              detail: tools.join('\n') + '\nSHA-256 ' + digest + '\n' + file
            });
            return answer.response === 1;
          }
        });
        if (!quitting && grant) await gateway.shareTools(grant);
        return gateway.state();
      }
      const result = await dialog.showOpenDialog(win, {
        title: '选择只读共享目录 / Select read-only folder', properties: ['openDirectory']
      });
      if (!quitting && !result.canceled && result.filePaths.length === 1) {
        await gateway.start(result.filePaths[0], terminal === true, browse === true, checkJS === true, roots === true);
      }
    } finally { choosingGatewayFolder = false; }
  } else if (action === 'stop') await gateway.stop();
  else if (action === 'copy') gateway.copy();
  else if (action !== 'state') throw Error('Unknown gateway action');
  return gateway.state();
});

ipcMain.handle('state:get', getPublicState);
ipcMain.handle('peer:list', () => peerNetwork?.list() || { running: false, peers: [] });
ipcMain.handle('peer:invite', () => peerNetwork.invite());
ipcMain.handle('peer:add', (_e, name, invite) => peerNetwork.add(name, invite));
ipcMain.handle('peer:remove', (_e, id) => peerNetwork.remove(id));
ipcMain.handle('peer:rekey', () => peerNetwork.regenerateInvite());
ipcMain.handle('peer:status', (_e, id) => peerNetwork.status(id));
ipcMain.handle('peer:messages', (_e, id) => peerNetwork.messages(id));
ipcMain.handle('peer:send', (_e, id, message) => peerNetwork.send(id, message));
ipcMain.handle('peer:screen', (_e, id, large) => peerNetwork.image(id, large === true));
ipcMain.handle('peer:command', (_e, id, cmd) => peerNetwork.command(id, cmd, 12));
ipcMain.handle('peer:input', (_e, id, data) => peerNetwork.input(id, data));
ipcMain.handle('peer:share', (_e, value) => peerNetwork.setScreen(value));
ipcMain.handle('peer:grant', (_e, duration, peerId) => peerNetwork.grantControl(duration, peerId));
ipcMain.handle('peer:revoke', () => peerNetwork.revokeControl());

ipcMain.handle('folder:choose', async () => {
  const result = await dialog.showOpenDialog(win, {
    properties: ['openDirectory', 'createDirectory']
  });
  if (result.canceled || !result.filePaths[0]) return null;
  return inspectFolder(result.filePaths[0]);
});
ipcMain.handle('drives:list', async () => discoverMountedDrives());
ipcMain.handle('folder:inspect', async (_e, folderPath) => inspectFolder(folderPath));

ipcMain.handle('settings:save', async (_e, incoming) => {
  const existing = await loadSettings();
  const settings = { ...existing, ...incoming };
  const apiKey =
    incoming.apiKey && incoming.apiKey !== '********'
      ? incoming.apiKey.trim()
      : await loadSavedApiKey();

  delete settings.apiKey;

  const ids = [settings.localTunnelId, settings.browserTunnelId, settings.metaTunnelId].filter(Boolean);
  if (ids.some(id => !/^tunnel_[0-9a-f]{32}$/.test(id))) throw new Error('Invalid tunnel ID: expected tunnel_ followed by 32 lowercase hex characters.');
  if (new Set(ids).size !== ids.length) throw new Error('Use a different tunnel ID for each service.');

  await fsp.mkdir(app.getPath('userData'), { recursive: true });
  await storeApiKey(apiKey, settings.rememberApiKey);
  await fsp.writeFile(configPath(), JSON.stringify(settings, null, 2), { mode: 0o600 });

  app.setLoginItemSettings({
    openAtLogin: Boolean(settings.startAtLogin),
    args: ['--hidden']
  });

  addLog('app', 'Settings saved.');
  scheduleUpdateChecks();
  await broadcastState();
  return { ok: true };
});

ipcMain.handle('local:start', async () => {
  await startTunnel('local');
  return { ok: true };
});
ipcMain.handle('local:stop', async () => {
  await stopTunnel('local');
  return { ok: true };
});
// Explicit setup/copy actions may prepare our own files and register our local host.
async function prepareCompanionForUser(){
  if(!['linux','win32'].includes(process.platform))throw Error('Chrome Companion setup supports Linux and Windows.');
  const root=path.join(app.getAppPath(),'bundled','browser-companion');
  const folder=path.join(root,'extension');
  const prepared=prepareExtension(folder,app.getPath('userData'));
  const script=path.join(root,process.platform==='win32'?'register-windows.mjs':'register-linux.mjs');
  const result=await execFileAsync(resolveNodeRuntime(),[script],{encoding:'utf8',windowsHide:true,timeout:10000,maxBuffer:65536});
  const info=JSON.parse(result.stdout);
  if(path.resolve(info.extension)!==path.resolve(folder)||prepared.extensionId!==info.extensionId)throw Error('Native host identity mismatch.');
  clipboard.writeText(prepared.extension);
  return prepared;
}
let companionSetupBusy=false;
async function runCompanionSetup(openChrome){
  if(companionSetupBusy)throw Error('Extension preparation is already running.');
  companionSetupBusy=true;
  try{
    const prepared=await prepareCompanionForUser();
    return openChrome?{...prepared,...await openExtensions()}:prepared;
  }finally{companionSetupBusy=false;}
}
ipcMain.handle('companion:extension-path',()=>extensionPath(app.getPath('userData')));
ipcMain.handle('companion:copy-path',()=>runCompanionSetup(false));
ipcMain.handle('companion:open-extensions',()=>openExtensions());
ipcMain.handle('companion:setup',()=>runCompanionSetup(true));
ipcMain.handle('companion:control', async (_e, action, pageId) => {
  if (!['status','pause','resume','approve','revoke','takeover','release'].includes(action)) throw Error('Invalid companion action.');
  if (!isRunning(browserProcess) || !activeCompanionMode) throw Error('Enable Browser Companion, save, and restart Web MCP first.');
  if (['approve','revoke','takeover','release'].includes(action) && !Number.isSafeInteger(pageId)) throw Error('Select an exact tab.');
  const controlDir=companionControlDir();
  if (action==='approve') {
    const snapshot=JSON.parse(await fsp.readFile(path.join(controlDir,'session.json'),'utf8'));
    const tab=snapshot.tabs.find(t=>t.pageId===pageId);
    if (!tab) throw Error('Tab no longer listed. Ask the agent to refresh its tab list.');
    const answer=await dialog.showMessageBox(win,{type:'question',buttons:['Cancel','Approve tab'],defaultId:0,cancelId:0,title:'Allow browser access?',message:'Allow Web MCP to read and operate tab '+pageId+' ('+tab.title+')?',detail:'Only this tab is approved. Existing signed-in sessions may be used. Revoke access when finished.'});
    if(answer.response!==1)return {cancelled:true};
    const latest=JSON.parse(await fsp.readFile(path.join(controlDir,'session.json'),'utf8'));
    if(latest.session!==snapshot.session||latest.tabs.find(t=>t.pageId===pageId)?.targetId!==tab.targetId)throw Error('Tab changed during confirmation. Refresh and try again.');
  }
  let result;
  try{result=await execFileAsync(resolveNodeRuntime(),[path.join(app.getAppPath(),'bundled','browser-companion','owner-cli.mjs'),action,...(pageId===undefined?[]:[String(pageId)])],{env:{...process.env,AP_COMPANION_CONTROL_DIR:controlDir},encoding:'utf8',windowsHide:true,timeout:4000,maxBuffer:262144});}
  catch(e){throw Error(String(e.stderr||e.message||'Companion not ready').split('\n').find(l=>l.startsWith('Error:'))||'Companion not ready.');}
  return action==='status'?JSON.parse(result.stdout):{message:result.stdout.trim()};
});
ipcMain.handle('browser:start', async () => {
  await startTunnel('browser');
  return { ok: true };
});
ipcMain.handle('browser:stop', async () => {
  await stopTunnel('browser');
  return { ok: true };
});
ipcMain.handle('meta:start', async () => {
  try { await startTunnel('meta'); return { ok: true }; }
  catch (error) { addLog('meta', 'Meta Manager tunnel startup error: ' + error.message); throw error; }
});
ipcMain.handle('meta:stop', async () => { await stopTunnel('meta'); return { ok: true }; });
ipcMain.handle('diagnostics:preview', async () => {
  lastDiagnosticReport = await buildSharedDiagnostics();
  return lastDiagnosticReport;
});
ipcMain.handle('diagnostics:copy', async () => {
  if (!lastDiagnosticReport) throw new Error('Generate and review diagnostics before copying.');
  clipboard.writeText(lastDiagnosticReport);
  return { copied: true };
});
ipcMain.handle('diagnostics:github', async () => {
  if (!lastDiagnosticReport) throw new Error('Generate and review diagnostics first.');
  // Issue draft only. The user must sign into GitHub, inspect it, and click Submit.
  const url = new URL('https://github.com/haseebgb92/meta-manager/issues/new');
  url.searchParams.set('title', 'Windows Meta Manager + MCP Bridge diagnostic report');
  url.searchParams.set('body', lastDiagnosticReport.slice(0, 3500));
  await shell.openExternal(url.toString());
  return { opened: true };
});
ipcMain.handle('servers:restart-all', async () => {
  await restartAll();
  return { ok: true };
});
ipcMain.handle('update:check', async () => performUpdateCheck());
ipcMain.handle('update:download', async () => performUpdateDownload());
ipcMain.handle('update:install', async () => performUpdateInstall());
ipcMain.handle('update:get-state', async () => updateState);

ipcMain.handle('open:external', async (_e, url) => {
  if (/^https:\/\//i.test(url)) await shell.openExternal(url);
});

app.whenReady().then(async () => {
  await createWindow();
  createTray();
  peerNetwork = createPeerNetwork({
    userData: app.getPath('userData'), clipboard, desktopCapturer, screen,
    log: message => addLog('peers', message),
    changed: () => { win?.webContents.send('peer:update'); refreshTrayMenu(); }
  });
  try { await peerNetwork.init(); }
  catch (error) { addLog('peers', 'Private peer listener failed: ' + error.message); }

  const settings = await loadSettings();
  if (process.argv.includes('--hidden')) {
    win.hide();
  } else {
    showWindow();
  }
  if (settings.startLocalOnLaunch) {
    startTunnel('local').catch(e => addLog('local', e.message));
  }
  if (settings.startBrowserOnLaunch) {
    startTunnel('browser').catch(e => addLog('browser', e.message));
  }
  if (settings.startMetaOnLaunch) {
    startTunnel('meta').catch(e => addLog('meta', e.message));
  }
  recoveryTimer=setInterval(()=>recovery.tick().catch(()=>{}),5000);
  recoveryTimer.unref?.();
  scheduleUpdateChecks();
  try {
    const provision=process.argv.find(arg=>arg.startsWith('--fleet-enroll='));
    if(provision&&(await readFleet('config',{mode:'off'})).mode==='off')await provisionFleetFromFile(provision.slice('--fleet-enroll='.length));
    else await activateFleet(await readFleet('config',{mode:'off'}));
  } catch(e) { addLog('app','Fleet startup failed'); }
});

app.on('window-all-closed', () => {});
app.on('before-quit', event => {
  if (quitCleanupStarted) return;
  event.preventDefault();
  quitCleanupStarted = true;
  quitting = true;
  recovery.close();
  if(recoveryTimer)clearInterval(recoveryTimer);
  if (updateInitialTimer) clearTimeout(updateInitialTimer);
  if (updateCheckTimer) clearInterval(updateCheckTimer);
  (async () => {
    try {
      await gateway.stop();
      if (process.platform !== 'linux') await stopTunnel('local');
      await stopTunnel('browser');
      await stopTunnel('meta');
      await stopFleet();
      await peerNetwork?.shutdown();
    } catch (error) {
      addLog('app', `Shutdown cleanup error: ${error.message}`);
    } finally {
      app.quit();
    }
  })();
});