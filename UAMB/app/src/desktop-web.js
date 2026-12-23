const path = require('node:path');
const fs = require('node:fs');
const execFile = require('node:util').promisify(require('node:child_process').execFile);

exports.desktopWeb = ({runtime, confirm, open}) => {
  const root = path.join(__dirname, '..', 'web');
  const extension = path.join(root, 'extension');
  const platform = process.platform;
  let busy = false;
  return async (action, browser) => {
    if (!['linux', 'win32'].includes(platform) ||
        !['chrome', 'edge'].includes(browser)) return { status: 'unsupported' };
    if (!['check', 'register', 'open'].includes(action) || busy) throw Error('Unavailable');
    busy = true;
    try {
      if (!fs.existsSync(path.join(extension, 'manifest.json')) ||
          !fs.existsSync(path.join(root, 'native-host.mjs'))) return { status: 'missing' };
      if (action === 'open') return { status: await open(extension) ? 'failed' : 'opened' };
      const node = runtime();
      const helper = path.join(root, platform === 'linux' ? 'register-linux.mjs' : 'register-windows.mjs');
      const inspect = async check => {
        const args = [helper];
        if (browser === 'edge') args.push('--edge');
        if (check) args.push('--check');
        const env = { ...process.env };
        delete env.CHROME_USER_DATA_DIR;
        const { stdout } = await execFile(node, args, { windowsHide: true, timeout: 10000, env });
        return JSON.parse(stdout);
      };
      let info = await inspect(true);
      if (action === 'register') {
        if (!await confirm(browser, info.manifestPath || info.hostFile, node, root)) return {status:'cancelled'};
        info = await inspect(false);
      }
      return { status: info.registered ? 'registered' : 'unverified', id: info.extensionId, extension };
    } finally { busy = false; }
  };
};
