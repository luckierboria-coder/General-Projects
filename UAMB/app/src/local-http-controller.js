const { spawn } = require('node:child_process');
const net = require('node:net');
const { randomBytes } = require('node:crypto');

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const port = s.address().port;
      s.close(err => err ? reject(err) : resolve(port));
    });
  });
}
function alive(child) {
  return Boolean(child && child.pid && child.exitCode === null && child.signalCode === null && !child.killed);
}
function delay(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }

function createLocalHttpController({ log, changed, spawnChild = spawn, choosePort = freePort, fetchHealth = fetch, retryDelays = [1000, 3000, 10000, 30000, 60000, 120000, 300000], stableResetMs = 120000 }) {
  let wanted = false, backend = null, tunnel = null, config = null;
  let queue = Promise.resolve(), timer = null, failures = 0, generation = 0, cleaning = false, healthySince = 0;
  const enqueue = fn => { const task = queue.then(fn); queue = task.catch(() => {}); return task; };
  const running = () => alive(backend) && alive(tunnel);
  const notify = () => { Promise.resolve().then(changed).catch(() => {}); };
  function cancelRetry() { if (timer) clearTimeout(timer); timer = null; }
  async function terminate(child) {
    if (!alive(child)) return;
    const exit = new Promise(resolve => child.once('exit', resolve));
    try { child.kill(); } catch {}
    await Promise.race([exit, delay(2000)]);
    if (child.exitCode === null && child.signalCode === null && child.pid) {
      try { child.kill('SIGKILL'); } catch {}
      await Promise.race([exit, delay(1000)]);
    }
    if (child.exitCode === null && child.signalCode === null && child.pid) {
      throw new Error('Local MCP child did not exit; refusing to start a duplicate.');
    }
  }
  async function cleanup() {
    // Clear identities only after stopping so a failure cannot cause duplicate children.
    cleaning = true;
    try {
      await terminate(tunnel); tunnel = null;
      await terminate(backend); backend = null;
    } finally { cleaning = false; notify(); }
  }
  function schedule() {
    if (!wanted || timer) return;
    if (healthySince && Date.now() - healthySince >= stableResetMs) failures = 0;
    healthySince = 0;
    // Continue at the capped delay until explicitly stopped. No request replay.
    const ms = retryDelays[Math.min(failures, retryDelays.length - 1)];
    failures = Math.min(failures + 1, retryDelays.length - 1);
    timer = setTimeout(() => {
      timer = null;
      enqueue(async () => {
        if (!wanted) return;
        try { await launch(); }
        catch (e) { log('Local MCP recovery failed: ' + e.message); schedule(); }
      }).catch(() => {});
    }, ms);
    timer.unref?.();
    log('Local MCP reconnect scheduled.');
  }
  function observe(child, name, token) {
    const safeLog = d => log(String(d).split(token).join('[local-token]'));
    child.stdout?.on('data', safeLog);
    child.stderr?.on('data', safeLog);
    let handled = false;
    const lost = detail => {
      if (handled) return; handled = true;
      if (child !== tunnel && child !== backend) return;
      log(name + ' stopped: ' + detail);
      notify();
      if (wanted && !cleaning) schedule();
    };
    child.once('error', e => lost(e.message));
    child.once('exit', (code, signal) => lost(String(code ?? signal)));
  }
  async function launch() {
    if (!wanted || running()) return;
    const attempt = generation;
    await cleanup();
    if (!wanted || attempt !== generation) return;
    const port = await choosePort();
    const url = 'http://127.0.0.1:' + port;
    const token = randomBytes(32).toString('hex');
    const endpoint = url + '/mcp/' + token;
    const backendEnv = { ...config.env, LOCAL_MCP_HTTP_PORT: String(port), LOCAL_MCP_HTTP_TOKEN: token };
    // Do not pass the cloud runtime key to the file-serving child.
    for (const key of ['CONTROL_PLANE_API_KEY','CONTROL_PLANE_TUNNEL_ID','MCP_COMMAND','MCP_SERVER_URL']) delete backendEnv[key];
    const opts = { windowsHide: true, stdio: ['ignore','pipe','pipe'] };
    try {
      backend = spawnChild(config.nodeRuntime, [config.serverPath], { ...opts, env: backendEnv });
      observe(backend, 'Local HTTP backend', token);
      let ready = false;
      for (let i = 0; i < 40 && wanted && attempt === generation && alive(backend); i++) {
        try {
          const response = await fetchHealth(url + '/health', { signal: AbortSignal.timeout(500) });
          const json = await response.json();
          if (response.ok && json.ok && json.name === 'local-folder-mcp') { ready = true; break; }
        } catch {}
        await delay(125);
      }
      if (!wanted || attempt !== generation) { await cleanup(); return; }
      if (!ready) throw new Error('Local HTTP backend did not become healthy.');
      const env = { ...config.env, MCP_SERVER_URL: endpoint };
      delete env.MCP_COMMAND;
      delete env.LOCAL_MCP_HTTP_TOKEN;
      tunnel = spawnChild(config.tunnelClient, ['run','--control-plane.tunnel-id',config.tunnelId,'--mcp.server-url',endpoint,'--health.listen-addr','127.0.0.1:0'], { ...opts, env });
      observe(tunnel, 'Local tunnel', token);
      if (!alive(tunnel)) throw new Error('Local tunnel failed to spawn.');
      healthySince = Date.now();
      log('Local Files tunnel using independent localhost HTTP backend.');
      notify();
    } catch (e) { await cleanup(); throw e; }
  }
  return {
    running,
    start(nextConfig) {
      if (wanted && (running() || config)) return enqueue(async () => {
        if (!running() && wanted) { cancelRetry(); failures = 0; try { await launch(); } catch (e) { schedule(); throw e; } }
      });
      wanted = true; config = nextConfig; failures = 0; generation++;
      return enqueue(async () => { try { await launch(); } catch (e) { schedule(); throw e; } });
    },
    stop() {
      wanted = false; generation++; cancelRetry();
      return enqueue(async () => { await cleanup(); if (!wanted) { config = null; failures = 0; } });
    }
  };
}
module.exports = { createLocalHttpController };
