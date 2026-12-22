const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

function desktopGateway({ runtime, entry, clipboard, changed, audit = () => {} }) {
  let active;
  const state = () => active
    ? { status: active.status, root: active.share ? undefined : active.root, tools: active.share?.tools, url: active.url, terminal: active.terminal, browse: active.browse, checkJS: active.checkJS, roots: active.roots }
    : { status: 'stopped' };

  function stop() {
    const session = active;
    if (!session) return Promise.resolve();
    if (session.status !== 'stopping') {
      session.status = 'stopping';
      changed(state());
      if (session.child.connected) session.child.disconnect();
      session.timer = setTimeout(() => session.child.kill('SIGKILL'), 5000);
    }
    return session.done;
  }

  function start(root, terminal = false, browse = false, checkJS = false, roots = false, share) {
    if (active || !path.isAbsolute(root)) throw Error('Invalid gateway start');
    const token = randomBytes(32).toString('hex');
    const env = { UAMB_TOKENS: token };
    if (share) {
      if (terminal || browse || checkJS || roots || !share.tools.length ||
          share.tools.some(scope => !/^@[a-z][a-z0-9]{0,19}\.[a-zA-Z0-9_.-]{1,80}$/.test(scope))) {
        throw Error('Invalid tool-only scope');
      }
      env.UAMB_REGISTRY_SHA256 = share.digest;
      env.UAMB_SCOPES = share.tools.join(',');
    }
    for (const key of ['SystemRoot', 'PATH', 'HOME', 'USERPROFILE', 'TEMP', 'TMP', 'TMPDIR']) {
      if (process.env[key]) env[key] = process.env[key];
    }
    const child = spawn(runtime(), [entry, root, '--http', '0', ...(share ? ['--registry', share.file] : []), ...(roots ? ['--client-roots'] : []), ...(checkJS ? ['--check-js'] : []), ...(browse ? ['--browse'] : []), ...(terminal ? ['--terminal'] : [])],
      { env, windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
    const session = active = { status: 'starting', child, root, share, token, terminal, browse, checkJS, roots };
    let finish;
    session.done = new Promise(resolve => { finish = resolve; });
    const ready = new Promise((resolve, reject) => {
      const deadline = setTimeout(() => {
        reject(Error('Gateway startup timed out'));
        stop();
      }, 20000);
      child.on('error', () => reject(Error('Gateway process failed')));
      function ended() {
        clearTimeout(deadline);
        clearTimeout(session.timer);
        if (active === session) active = undefined;
        if (session.copied && clipboard.readText() === token) clipboard.clear();
        finish();
        reject(Error('Gateway stopped before startup'));
        changed(state());
      }
      child.once('exit', ended);
      if (!child.pid) child.once('close', ended);
      child.on('message', message => {
        if (active === session && message?.audit) audit(message.audit);
      });
      child.once('message', port => {
        if (session.status !== 'starting' || !Number.isInteger(port) || port < 1 || port > 65535) return;
        clearTimeout(deadline);
        session.status = 'running';
        session.url = 'http://127.0.0.1:' + port + '/mcp';
        changed(state());
        resolve(state());
      });
    });
    changed(state());
    return ready;
  }

  function copy() {
    if (active?.status !== 'running') throw Error('Gateway unavailable');
    clipboard.writeText(active.token);
    active.copied = true;
  }
  async function shareTools(grant) {
    if (!grant?.digest || !grant.file) throw Error('Missing approval');
    // Gateway CLI requires a mount. Use an empty private directory with no token grant.
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'uamb-empty-'));
    try {
      return start(root, false, false, false, false, grant);
    } finally {
      if (active?.root === root) {
        active.done.then(() => fs.rmdirSync(root)).catch(() => {});
      } else {
        fs.rmdirSync(root);
      }
    }
  }
  return { start, shareTools, state, stop, copy };
}
module.exports = { desktopGateway };
