let state = null;
let roots = [];
let mountedDrives = [];
const $ = id => document.getElementById(id);

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
}

function rootNameFromPath(p) {
  const bits = String(p).replace(/[\\/]+$/, '').split(/[\\/]/);
  return (bits.pop() || 'root').replace(/[^a-zA-Z0-9_-]/g, '_');
}

function humanBytes(bytes) {
  const n = Number(bytes || 0);
  if (!n) return 'Unknown size';
  const units = ['B','KB','MB','GB','TB'];
  let v = n, i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v >= 10 || i === 0 ? v.toFixed(0) : v.toFixed(1)} ${units[i]}`;
}

function cleanTunnel(id) {
  if (!id) return 'Tunnel not configured';
  return id.length > 20 ? `${id.slice(0, 12)}…${id.slice(-6)}` : id;
}

function setServicePill(id, running) {
  const el = $(id);
  el.textContent = running ? 'Running' : 'Offline';
  el.classList.toggle('on', running);
}


function renderUpdateState(update) {
  if (!update) return;
  $('currentVersion').textContent = update.currentVersion || state?.appVersion || '—';
  $('latestVersion').textContent = update.latestVersion || '—';
  $('updateStatusText').textContent = update.message || 'Updates have not been checked yet.';

  const badge = $('updateBadge');
  const labels = {
    idle: 'Not checked',
    checking: 'Checking…',
    available: 'Update available',
    downloading: 'Downloading…',
    ready: 'Ready',
    installing: 'Installing…',
    error: 'Error',
    'up-to-date': 'Up to date'
  };
  badge.textContent = labels[update.status] || update.status || 'Unknown';
  badge.classList.toggle('good', update.status === 'up-to-date' || update.status === 'ready');
  badge.classList.toggle('on', update.status === 'available' || update.status === 'downloading');

  $('checkUpdates').disabled = ['checking','downloading','installing'].includes(update.status);
  $('downloadUpdate').hidden = update.status !== 'available';
  $('installUpdate').hidden = update.status !== 'ready';

  const progress = update.progress;
  const wrap = $('updateProgressWrap');
  if (update.status === 'downloading' || update.status === 'ready') {
    wrap.hidden = false;
    const percent = progress?.percent ?? (update.status === 'ready' ? 100 : 0);
    $('updateProgressBar').style.width = `${Math.max(0, Math.min(100, percent || 0))}%`;
    $('updateProgressLabel').textContent = percent == null ? 'Downloading…' : `${percent}%`;
  } else {
    wrap.hidden = true;
  }
}

function setStatus(s) {
  state = s;
  const cfg = s.settings || {};

  $('localState').textContent = s.localRunning ? 'Running' : 'Stopped';
  $('browserState').textContent = s.browserRunning ? 'Running' : 'Stopped';
  $('localMeta').textContent = s.localRunning ? 'Secure tunnel active' : 'No local tunnel active';
  $('browserMeta').textContent = s.browserRunning ? 'Browser tunnel active' : 'No browser tunnel active';
  setServicePill('localDot', s.localRunning);
  setServicePill('browserDot', s.browserRunning);

  $('localToggle').textContent = s.localRunning ? 'Stop Local' : 'Start Local';
  $('browserToggle').textContent = s.browserRunning ? 'Stop Web' : 'Start Web';
  $('metaToggle').textContent = s.metaRunning ? 'Stop Meta' : 'Start Meta';
  $('localToggle').classList.toggle('stop', s.localRunning);
  $('browserToggle').classList.toggle('stop', s.browserRunning);
  $('metaToggle').classList.toggle('stop', Boolean(s.metaRunning));

  $('keyState').textContent = s.hasApiKey ? 'Valid' : 'Not configured';
  $('keyPill').textContent = s.hasApiKey ? 'Stored' : 'Missing';
  $('keyPill').classList.toggle('good', s.hasApiKey);

  const anyRunning = s.localRunning || s.browserRunning || s.metaRunning;
  $('sidebarDot').classList.toggle('on', anyRunning);
  $('sidebarStatus').textContent = anyRunning ? 'Services running' : 'Services stopped';
  $('sidebarSub').textContent = [s.localRunning ? 'Local' : '', s.browserRunning ? 'Web' : '', s.metaRunning ? 'Meta' : ''].filter(Boolean).join(' + ') || 'Local + Web + Meta MCP';

  $('localTunnelLabel').textContent = cleanTunnel(cfg.localTunnelId);
  $('browserTunnelLabel').textContent = cleanTunnel(cfg.browserTunnelId);
  $('metaTunnelLabel').textContent = cleanTunnel(cfg.metaTunnelId);
  $('detectedTunnelClient').textContent = s.tunnelClientPath || 'Not found';
  $('clientStatus').textContent = s.tunnelClientPath ? 'Detected' : 'Not found';
  $('visionStatus').textContent = cfg.browserVision ? 'Enabled' : 'Disabled';
  renderUpdateState(s.update);
  $('statsStatus').textContent = cfg.browserUsageStatistics ? 'Enabled' : 'Disabled';

  if (!$('localTunnelId').dataset.dirty) $('localTunnelId').value = cfg.localTunnelId || '';
  if (!$('browserTunnelId').dataset.dirty) $('browserTunnelId').value = cfg.browserTunnelId || '';
  if (!$('metaTunnelId').dataset.dirty) $('metaTunnelId').value = cfg.metaTunnelId || '';
  if (!$('apiKey').dataset.dirty) $('apiKey').value = s.hasApiKey ? '********' : '';
}

function updateCounts() {
  $('rootCount').textContent = `${roots.length} ${roots.length === 1 ? 'folder' : 'folders'}`;
  const accessible = mountedDrives.filter(d => d.accessible).length;
  $('mountCount').textContent = state?.platform === 'linux'
    ? `${accessible} mounted ${accessible === 1 ? 'drive' : 'drives'} detected`
    : 'Mounted-drive discovery is available on Linux';
}

function renderRoots() {
  const holder = $('roots');
  holder.innerHTML = '';
  if (!roots.length) {
    holder.innerHTML = '<div class="empty-state">No folders are exposed yet. Add a local folder or mounted drive.</div>';
    updateCounts();
    return;
  }

  roots.forEach((r, i) => {
    const row = document.createElement('div');
    row.className = 'root-row';
    row.innerHTML = `
      <div class="root-name-wrap">
        <div class="folder-badge">▣</div>
        <input class="root-name" value="${escapeHtml(r.name || rootNameFromPath(r.path))}" aria-label="Root name" />
      </div>
      <div class="path" title="${escapeHtml(r.path)}">${escapeHtml(r.path)}</div>
      <select class="root-mode">
        <option value="read-write" ${r.mode !== 'read-only' ? 'selected' : ''}>Read / write</option>
        <option value="read-only" ${r.mode === 'read-only' ? 'selected' : ''}>Read only</option>
      </select>
      <button class="remove-root">Remove</button>`;
    row.querySelector('.root-name').oninput = e => { roots[i].name = e.target.value; window.markBridgeUnsaved?.(); };
    row.querySelector('.root-mode').onchange = e => { roots[i].mode = e.target.value; window.markBridgeUnsaved?.(); };
    row.querySelector('.remove-root').onclick = () => {
      roots.splice(i, 1);
      renderRoots();
      window.markBridgeUnsaved?.();
    };
    holder.appendChild(row);
  });
  updateCounts();
}

function isPathAlreadyAdded(p) {
  return roots.some(r => String(r.path) === String(p));
}

function safeRootName(name, fallback) {
  return String(name || fallback || 'drive').replace(/[^a-zA-Z0-9_-]/g, '_');
}

function renderMountedDrives() {
  const holder = $('mountedDrives');
  holder.innerHTML = '';

  if (state?.platform !== 'linux') {
    holder.innerHTML = '<div class="empty-state">Mounted-drive discovery is only needed on Linux. On Windows, use Add folder to select any drive.</div>';
    updateCounts();
    return;
  }

  if (!mountedDrives.length) {
    holder.innerHTML = '<div class="empty-state">No external mounted drives detected under /mnt, /media or /run/media.</div>';
    updateCounts();
    return;
  }

  for (const drive of mountedDrives) {
    const card = document.createElement('div');
    card.className = 'drive-card';
    const added = isPathAlreadyAdded(drive.path);
    card.innerHTML = `
      <div class="drive-top">
        <div class="drive-icon">▤</div>
        <div>
          <strong>${escapeHtml(drive.name || drive.label || 'Mounted drive')}</strong>
          <span>${escapeHtml([humanBytes(drive.size), drive.filesystem || null].filter(Boolean).join(' · '))}</span>
        </div>
      </div>
      <div class="drive-meta">${escapeHtml(drive.path)}</div>
      <div class="drive-actions">
        <button class="outline-btn add-drive" ${!drive.accessible || added ? 'disabled' : ''}>
          ${added ? 'Added' : drive.accessible ? 'Add whole drive' : 'Not accessible'}
        </button>
      </div>`;
    const btn = card.querySelector('.add-drive');
    if (!btn.disabled) {
      btn.onclick = () => {
        roots.push({
          name: safeRootName(drive.label || drive.name, rootNameFromPath(drive.path)),
          path: drive.path,
          mode: 'read-write'
        });
        renderRoots();
        renderMountedDrives();
        window.markBridgeUnsaved?.();
      };
    }
    holder.appendChild(card);
  }
  updateCounts();
}

async function loadMountedDrives() {
  const holder = $('mountedDrives');
  holder.innerHTML = '<div class="empty-state">Checking mounted drives…</div>';
  try {
    mountedDrives = await window.bridge.listMountedDrives();
    if (!Array.isArray(mountedDrives)) mountedDrives = [];
  } catch {
    mountedDrives = [];
  }
  renderMountedDrives();
}

async function load() {
  state = await window.bridge.getState();
  const cfg = state.settings || {};
  roots = Array.isArray(cfg.roots) ? JSON.parse(JSON.stringify(cfg.roots)) : [];

  ['rememberApiKey','enableWrite','enableShell','fullShell','browserCompanion','browserVision','browserUsageStatistics','startAtLogin','startLocalOnLaunch','startBrowserOnLaunch','startMetaOnLaunch','automaticUpdateChecks']
    .forEach(id => $(id).checked = Boolean(cfg[id]));

  $('customTunnelClient').value = cfg.customTunnelClient || '';
  setStatus(state);
  renderRoots();
  $('logs').textContent = (state.logs || []).join('\n');
  await loadMountedDrives();
}

$('addFolder').onclick = async () => {
  try {
    const selected = await window.bridge.chooseFolder();
    if (!selected?.path) return;
    if (isPathAlreadyAdded(selected.path)) {
      $('message').textContent = 'That folder is already exposed.';
      return;
    }
    roots.push({
      name: rootNameFromPath(selected.path),
      path: selected.path,
      mode: selected.writable ? 'read-write' : 'read-only'
    });
    renderRoots();
    window.markBridgeUnsaved?.();
  } catch (e) {
    $('message').textContent = e.message || String(e);
  }
};

$('refreshDrives').onclick = loadMountedDrives;
$('checkUpdates').onclick = async () => {
  try { renderUpdateState(await window.bridge.checkForUpdates()); }
  catch (e) { $('message').textContent = e.message || String(e); }
};

$('downloadUpdate').onclick = async () => {
  try { renderUpdateState(await window.bridge.downloadUpdate()); }
  catch (e) { $('message').textContent = e.message || String(e); }
};

$('installUpdate').onclick = async () => {
  try { await window.bridge.installUpdate(); }
  catch (e) { $('message').textContent = e.message || String(e); }
};


$('save').onclick = async () => {
  try {
    $('message').textContent = 'Saving…';
    const settings = {
      apiKey: $('apiKey').value,
      localTunnelId: $('localTunnelId').value.trim(),
      browserTunnelId: $('browserTunnelId').value.trim(),
      metaTunnelId: $('metaTunnelId').value.trim(),
      rememberApiKey: $('rememberApiKey').checked,
      roots,
      enableWrite: $('enableWrite').checked,
      enableShell: $('enableShell').checked,
      fullShell: $('fullShell').checked,
      browserCompanion: $('browserCompanion').checked,
      browserVision: $('browserVision').checked,
      browserUsageStatistics: $('browserUsageStatistics').checked,
      startAtLogin: $('startAtLogin').checked,
      startLocalOnLaunch: $('startLocalOnLaunch').checked,
      startBrowserOnLaunch: $('startBrowserOnLaunch').checked,
      startMetaOnLaunch: $('startMetaOnLaunch').checked,
      automaticUpdateChecks: $('automaticUpdateChecks').checked,
      customTunnelClient: $('customTunnelClient').value.trim()
    };
    await window.bridge.saveSettings(settings);
    $('apiKey').dataset.dirty = '';
    $('localTunnelId').dataset.dirty = '';
    $('browserTunnelId').dataset.dirty = '';
    $('metaTunnelId').dataset.dirty = '';
    $('message').textContent = 'Saved.';
    window.bridgeMarkSaved?.();
  } catch (e) {
    $('message').textContent = e.message || String(e);
  }
};

$('localToggle').onclick = async () => {
  try { state.localRunning ? await window.bridge.stopLocal() : await window.bridge.startLocal(); }
  catch (e) { $('message').textContent = e.message || String(e); }
};

$('browserToggle').onclick = async () => {
  try { state.browserRunning ? await window.bridge.stopBrowser() : await window.bridge.startBrowser(); }
  catch (e) { $('message').textContent = e.message || String(e); }
};
$('metaToggle').onclick = async () => {
  try {
    $('metaHelp').textContent = 'Checking Meta Manager local MCP service and secure tunnel…';
    const wasRunning = state.metaRunning;
    wasRunning ? await window.bridge.stopMeta() : await window.bridge.startMeta();
    $('metaHelp').textContent = wasRunning ? 'Tunnel stopped.' : 'Tunnel launch requested. Check Logs for connection status.';
  } catch (e) {
    const reason = e.message || String(e);
    $('metaHelp').textContent = 'Connection failed: ' + reason;
    $('message').textContent = reason;
  }
};

$('restartAll').onclick = async () => {
  try { await window.bridge.restartAll(); }
  catch (e) { $('message').textContent = e.message || String(e); }
};

$('previewDiagnostics').onclick = async () => {
  $('diagnosticMessage').textContent = 'Collecting sanitized local diagnostics…';
  $('reportDiagnostics').disabled = true;
  $('copyDiagnostics').disabled = true;
  try {
    const report = await window.bridge.previewDiagnostics();
    $('diagnosticPreview').textContent = report;
    $('diagnosticPreview').hidden = false;
    $('reportDiagnostics').disabled = false;
    $('copyDiagnostics').disabled = false;
    $('diagnosticMessage').textContent = 'Review the report. A GitHub issue is never submitted automatically.';
  } catch (error) {
    $('diagnosticMessage').textContent = 'Unable to prepare diagnostics: ' + String(error.message || error);
  }
};
$('copyDiagnostics').onclick = async () => {
  try { await window.bridge.copyDiagnostics(); $('diagnosticMessage').textContent = 'Sanitized report copied.'; }
  catch (error) { $('diagnosticMessage').textContent = String(error.message || error); }
};
$('reportDiagnostics').onclick = async () => {
  try {
    await window.bridge.reportDiagnostics();
    $('diagnosticMessage').textContent = 'GitHub issue draft opened. You must sign in, review and submit it manually.';
  } catch (error) {
    $('diagnosticMessage').textContent = 'Could not open GitHub: ' + String(error.message || error);
  }
};

$('clearLogs').onclick = () => $('logs').textContent = '';

['apiKey','localTunnelId','browserTunnelId','metaTunnelId'].forEach(id => {
  $(id).oninput = () => $(id).dataset.dirty = '1';
});

document.querySelectorAll('button.link').forEach(b => {
  b.onclick = () => window.bridge.openExternal(b.dataset.url);
});

// Navigation is handled by navigation.js with isolated tab panels and keyboard support.

window.bridge.onState(next => {
  setStatus(next);
});

window.bridge.onUpdateState(renderUpdateState);

window.bridge.onLog(line => {
  const log = $('logs');
  log.textContent += (log.textContent ? '\n' : '') + line;
  log.scrollTop = log.scrollHeight;
});

load();

let companionView=null,companionBusy=false;
const companionButtons=['companionRefresh','companionApprove','companionRevoke','companionTakeover','companionRelease','companionPause','companionResume'];
function renderCompanionButtons(){
 const t=companionView?.tabs.find(t=>String(t.pageId)===$('companionTabs').value);
 const managed=!!t&&!t.revoked&&(t.agentCreated||t.approved),running=!!companionView;
 $('companionRefresh').disabled=companionBusy;
 $('companionApprove').disabled=companionBusy||!t||managed;
 $('companionRevoke').disabled=companionBusy||!managed;
 $('companionTakeover').disabled=companionBusy||!managed||t.humanPaused;
 $('companionRelease').disabled=companionBusy||!managed||!t.humanPaused;
 $('companionPause').disabled=companionBusy||!running||companionView.paused;
 $('companionResume').disabled=companionBusy||!running||!companionView.paused;
 $('companionTabDetail').textContent=t?(t.humanPaused?'You have control. Complete verification or manual work yourself, then return this tab to the AI when ready.':managed?(t.monitor==='ready'?'Watching is safe. Human input between agent actions pauses this tab.':'Use Take over before interacting with this tab.'):'This tab is private until explicitly approved.'):'Ask the agent to list its browser tabs. The optional Chrome extension provides tab grouping.';
}
async function companionAction(action,pageId){
 if(companionBusy)return;companionBusy=true;renderCompanionButtons();
 const status=$('companionStatus');
 try{
  if(action!=='status')await window.bridge.companionControl(action,pageId);
  const result=await window.bridge.companionControl('status');companionView=result;
  const select=$('companionTabs'),selected=select.value;select.replaceChildren();
  for(const t of result.tabs||[]){
   const option=document.createElement('option');option.value=String(t.pageId);
   const label=t.revoked?'revoked':t.humanPaused?'owner control':t.agentCreated?'AI managed':t.approved?'approved':'private';
   option.textContent=t.pageId+' · '+t.title+' · '+label;select.append(option);
  }
  if(!select.options.length)select.add(new Option('No tabs listed',''));
  if([...select.options].some(o=>o.value===selected))select.value=selected;
  const count=(result.tabs||[]).filter(t=>!t.revoked&&(t.agentCreated||t.approved)).length;
  status.textContent=count+' managed tab'+(count===1?'':'s')+' · '+(result.paused?'Globally paused':'Ready');
  $('companionBadge').textContent=result.paused?'Paused':'Connected';
 }catch(e){companionView=null;status.textContent=e.message||String(e);$('companionBadge').textContent='Offline';$('companionTabs').replaceChildren(new Option('No tabs listed',''));}
 finally{companionBusy=false;renderCompanionButtons();}
}
$('companionTabs').onchange=renderCompanionButtons;
$('companionRefresh').onclick=()=>companionAction('status');
$('companionPause').onclick=()=>companionAction('pause');
$('companionResume').onclick=()=>companionAction('resume');
for(const [id,action] of [['companionApprove','approve'],['companionRevoke','revoke'],['companionTakeover','takeover'],['companionRelease','release']]){
 $(id).onclick=()=>{if($('companionTabs').value)companionAction(action,Number($('companionTabs').value));};
}
document.addEventListener('bridge:tabchange',e=>{if(e.detail?.to==='browser')companionAction('status');});
renderCompanionButtons();

const companionPath=$('companionExtensionPath');
const setupButtons=['companionSetup','companionCopyPath','companionOpenExtensions'];
async function showExtensionPath(){
 try{companionPath.value=await window.bridge.companionExtensionPath();}
 catch(e){companionPath.placeholder='Folder unavailable';}
}
void showExtensionPath();
async function extensionSetupAction(action){
 const result=$('companionSetupResult');
 for(const id of setupButtons)$(id).disabled=true;
 result.hidden=false;result.textContent=action==='open'?'Opening Chrome Extensions…':'Preparing extension…';
 try{
  const info=await (action==='copy'?window.bridge.companionCopyPath():action==='open'?window.bridge.companionOpenExtensions():window.bridge.companionSetup());
  if(info.extension)companionPath.value=info.extension;
  result.textContent=(info.warning?info.warning+' ':'')+(action==='open'?(info.opened?'Chrome Extensions opened.':'Open chrome://extensions in Chrome.'):action==='copy'?'Extension ready. Folder path copied.':'Extension ready and folder path copied.'+(info.opened?' Chrome Extensions opened.':''))+' Enable Developer mode, click Load unpacked and paste the folder.';
 }catch(e){result.textContent=e.message||'Extension setup failed.';}
 finally{for(const id of setupButtons)$(id).disabled=false;}
}
$('companionCopyPath').onclick=()=>extensionSetupAction('copy');
$('companionOpenExtensions').onclick=()=>extensionSetupAction('open');
$('companionSetup').onclick=()=>extensionSetupAction('setup');
