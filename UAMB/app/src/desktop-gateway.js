const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const path = require('node:path');

function desktopGateway({ runtime, entry, clipboard, changed, audit = () => {} }) {
  let active;
  const state = () => active
    ? { status: active.status, root: active.root, url: active.url, terminal: active.terminal, browse: active.browse, checkJS: active.checkJS, roots: active.roots }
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

  function start(root, terminal = false, browse = false, checkJS = false, roots = false) {
    if (active || !path.isAbsolute(root)) throw Error('Invalid gateway start');
    const token = randomBytes(32).toString('hex');
    const env = { UAMB_TOKENS: token };
    for (const key of ['SystemRoot', 'PATH', 'HOME', 'USERPROFILE', 'TEMP', 'TMP', 'TMPDIR']) {
      if (process.env[key]) env[key] = process.env[key];
    }
    const child = spawn(runtime(), [entry, root, '--http', '0', ...(roots ? ['--client-roots'] : []), ...(checkJS ? ['--check-js'] : []), ...(browse ? ['--browse'] : []), ...(terminal ? ['--terminal'] : [])],
      { env, windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
    const session = active = { status: 'starting', child, root, token, terminal, browse, checkJS, roots };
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
  return { start, state, stop, copy };
}
module.exports = { desktopGateway };
