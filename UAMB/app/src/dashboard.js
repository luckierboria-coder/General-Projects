const { ipcMain, dialog, clipboard, shell } = require('electron');
const path = require('node:path');
const execFileAsync = require('node:util').promisify(require('node:child_process').execFile);

exports.dashboard = function dashboard({getWindow, isQuitting, resolveNodeRuntime, addLog}) {
  const gateway = require('./desktop-gateway').desktopGateway({
    runtime: resolveNodeRuntime,
    entry: path.join(__dirname, '..', 'gateway.mjs'),
    clipboard,
    audit: ({ operation, outcome }) => {
      if (getWindow() && !getWindow().isDestroyed()) addLog('gateway', operation + ' ' + outcome);
    },
    changed: state => {
      if (getWindow() && !getWindow().isDestroyed()) getWindow().webContents.send('gateway:changed', state);
    }
  });
  const managePeers = require('./peer-approval').peerApproval({
    file: process.env.UAMB_REGISTRY_PATH,
    pin: process.env.UAMB_REGISTRY_SHA256,
    run: checkPeers,
    async choose() {
      const selection = await dialog.showOpenDialog(getWindow(), {
        title: '选择待审核注册表 / Review registry', properties: ['openFile'],
        filters: [{ name: 'Registry', extensions: ['json'] }]
      });
      if (!isQuitting() && !selection.canceled) return selection.filePaths[0];
    },
    async confirm(file, digest) {
      const answer = await dialog.showMessageBox(getWindow(), {
        type: 'warning', defaultId: 0, cancelId: 0,
        buttons: ['取消 / Cancel', '本次运行批准 / Approve for session'],
        message: '已审核代码、依赖和完整参数？检查时将运行服务。\nReviewed code, dependencies and all arguments? Health checks execute these programs.',
        detail: '仅用于健康检查，将替换当前授权。仅入口文件有哈希保护。\nReplaces the health grant. Dependencies are not pinned.\n' + file + '\nSHA-256 ' + digest
      });
      return !isQuitting() && answer.response === 1;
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
      const answer = await dialog.showMessageBox(getWindow(), {
        type: 'question', defaultId: 0, cancelId: 0,
        buttons: ['取消 / Cancel', '注册 / Register'],
        message: '为当前用户注册 UAMB Web / Register UAMB Web for ' + browser,
        detail: '将更新本机通信配置和共享启动脚本，可能影响其他浏览器。扩展仍需手动加载。\nUpdates host registration and shared launcher across browsers. Load the extension manually.\n' +
          [file, node, root].join('\n')
      });
      return !isQuitting() && answer.response === 1;
    }
  });
  function requireDashboard(event) {
    if (isQuitting() || !getWindow() || event.senderFrame !== getWindow().webContents.mainFrame ||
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
              const chosen = await dialog.showOpenDialog(getWindow(), {
                title: '选择仅含待共享工具的注册表 / Select tools to share',
                properties: ['openFile'], filters: [{ name: 'Registry', extensions: ['json'] }]
              });
              if (!isQuitting() && !chosen.canceled) return chosen.filePaths[0];
            },
            review: file => checkPeers('review', file),
            async confirm(file, digest, tools) {
              if (isQuitting()) return false;
              const answer = await dialog.showMessageBox(getWindow(), {
                type: 'warning', defaultId: 0, cancelId: 0,
                buttons: ['取消 / Cancel', '共享这些工具 / Share these tools'],
                message: '令牌持有者可执行以下工具，可能产生写入或网络操作。请核对代码、依赖和参数。\nToken holders can run these tools, including their side effects. Review code, dependencies and arguments.',
                detail: tools.join('\n') + '\nSHA-256 ' + digest + '\n' + file
              });
              return answer.response === 1;
            }
          });
          if (!isQuitting() && grant) await gateway.shareTools(grant);
          return gateway.state();
        }
        const result = await dialog.showOpenDialog(getWindow(), {
          title: '选择只读共享目录 / Select read-only folder', properties: ['openDirectory']
        });
        if (!isQuitting() && !result.canceled && result.filePaths.length === 1) {
          await gateway.start(result.filePaths[0], terminal === true, browse === true, checkJS === true, roots === true);
        }
      } finally { choosingGatewayFolder = false; }
    } else if (action === 'stop') await gateway.stop();
    else if (action === 'copy') gateway.copy();
    else if (action !== 'state') throw Error('Unknown gateway action');
    return gateway.state();
  });

  return gateway;
};
