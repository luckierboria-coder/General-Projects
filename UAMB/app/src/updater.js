const https = require('node:https');
const http = require('node:http');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');

const REPO = 'haseebgb92/ChatGPT-MCp';
const RELEASE_ORIGIN = 'https://github.com';
const LATEST = `${RELEASE_ORIGIN}/${REPO}/releases/latest`;
const USER_AGENT = 'MCP-Bridge-Updater';

function parseVersion(input) {
  const match = String(input || '').trim().replace(/^v/i, '').match(/^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/);
  return match ? match.slice(1).map(Number) : null;
}

function compareVersions(a, b) {
  const av = parseVersion(a);
  const bv = parseVersion(b);
  if (!av || !bv) return 0;
  for (let i = 0; i < 3; i++) {
    if (av[i] !== bv[i]) return av[i] > bv[i] ? 1 : -1;
  }
  // A stable build is newer than a release candidate with the same core version.
  const prerelease = v => String(v).trim().replace(/^v/i, '').split('+')[0].split('-').slice(1).join('-');
  const ap = prerelease(a), bp = prerelease(b);
  if (!ap && bp) return 1;
  if (ap && !bp) return -1;
  if (ap === bp) return 0;
  const aa = ap.split('.'), bb = bp.split('.');
  for (let i = 0; i < Math.max(aa.length, bb.length); i++) {
    if (aa[i] === undefined) return -1;
    if (bb[i] === undefined) return 1;
    if (aa[i] === bb[i]) continue;
    const an = /^\d+$/.test(aa[i]), bn = /^\d+$/.test(bb[i]);
    if (an && bn) return Number(aa[i]) > Number(bb[i]) ? 1 : -1;
    if (an !== bn) return an ? -1 : 1;
    return aa[i] > bb[i] ? 1 : -1;
  }
  return 0;
}

function requestBuffer(url, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 8) return reject(new Error('Too many download redirects.'));
    const client = url.startsWith('https:') ? https : http;
    const req = client.get(url, {
      headers: {
        'User-Agent': USER_AGENT,
        'Accept': 'application/vnd.github+json'
      }
    }, res => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        const next = new URL(res.headers.location, url).toString();
        requestBuffer(next, redirects + 1).then(resolve, reject);
        return;
      }
      if (res.statusCode < 200 || res.statusCode >= 300) {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', d => body += d);
        res.on('end', () => reject(new Error(`Update server returned HTTP ${res.statusCode}: ${body.slice(0, 180)}`)));
        return;
      }
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks)));
    });
    req.setTimeout(30000, () => req.destroy(new Error('Update request timed out.')));
    req.on('error', reject);
  });
}

// The public release redirect does not consume GitHub REST API quota.
function latestReleaseLocation() {
  return new Promise((resolve, reject) => {
    const req = https.get(LATEST, {headers:{'User-Agent':USER_AGENT,'Accept':'text/html'}}, res => {
      res.resume();
      if (![301,302,303,307,308].includes(res.statusCode) || !res.headers.location) {
        reject(new Error('Release discovery returned HTTP '+res.statusCode+'. Use the official releases page if this persists.'));
        return;
      }
      resolve(res.headers.location);
    });
    req.setTimeout(15000,()=>req.destroy(new Error('Release discovery timed out.')));
    req.on('error',reject);
  });
}
function parseReleaseLocation(location) {
  const u = new URL(location, LATEST);
  const prefix = '/'+REPO+'/releases/tag/';
  if (u.origin !== RELEASE_ORIGIN || !u.pathname.startsWith(prefix) || u.search || u.hash || u.username || u.password)
    throw new Error('Unexpected release redirect.');
  const tag=u.pathname.slice(prefix.length);
  if (!/^v[0-9]{1,5}\.[0-9]{1,5}\.[0-9]{1,5}$/.test(tag)) throw new Error('Invalid stable release tag.');
  return {tag,version:tag.slice(1),htmlUrl:u.href};
}
function releaseAsset(tag, platform, arch) {
  if (arch !== 'x64') return null;
  const suffix = platform==='win32'?'win-x64.exe':platform==='linux'?'linux-amd64.deb':null;
  if (!suffix) return null;
  const name='MCP-Bridge-'+tag.slice(1)+'-'+suffix;
  return {name,size:0,url:RELEASE_ORIGIN+'/'+REPO+'/releases/download/'+tag+'/'+name};
}
async function checkForUpdate(currentVersion, platform, arch, {discover=latestReleaseLocation, readChecksum=requestBuffer}={}) {
  const release=parseReleaseLocation(await discover());
  const available=compareVersions(release.version,currentVersion)>0;
  const asset=releaseAsset(release.tag,platform,arch);
  const checksumAsset=asset?{name:asset.name+'.sha256',url:asset.url+'.sha256'}:null;
  if (available && checksumAsset) {
    const checksum=(await readChecksum(checksumAsset.url)).toString('utf8').trim().split(/\s+/)[0];
    if (!/^[a-f0-9]{64}$/i.test(checksum||'')) throw new Error('Release checksum is missing or invalid.');
  }
  return {currentVersion,latestVersion:release.version,available,releaseName:release.tag,
    notes:'See the official release page for release notes.',publishedAt:null,htmlUrl:release.htmlUrl,asset,checksumAsset};
}

async function sha256File(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('error', reject);
    stream.on('data', chunk => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

async function downloadFile(url, destination, onProgress) {
  await fsp.mkdir(path.dirname(destination), { recursive: true });
  const clientFor = u => u.startsWith('https:') ? https : http;

  return new Promise((resolve, reject) => {
    const start = (nextUrl, redirects = 0) => {
      if (redirects > 8) return reject(new Error('Too many download redirects.'));
      const req = clientFor(nextUrl).get(nextUrl, { headers: { 'User-Agent': USER_AGENT } }, res => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
          res.resume();
          start(new URL(res.headers.location, nextUrl).toString(), redirects + 1);
          return;
        }
        if (res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          reject(new Error(`Download failed with HTTP ${res.statusCode}.`));
          return;
        }
        const total = Number(res.headers['content-length'] || 0);
        let received = 0;
        const out = fs.createWriteStream(destination, { mode: 0o600 });
        res.on('data', chunk => {
          received += chunk.length;
          if (onProgress) onProgress({ received, total, percent: total ? Math.round(received * 100 / total) : null });
        });
        res.pipe(out);
        out.on('finish', () => out.close(() => resolve(destination)));
        out.on('error', reject);
      });
      req.setTimeout(60000, () => req.destroy(new Error('Download timed out.')));
      req.on('error', reject);
    };
    start(url);
  });
}

async function downloadAndVerify(update, updatesDir, onProgress) {
  if (!update?.asset?.url) throw new Error('No installer is available for this platform.');
  if (!update?.checksumAsset?.url) throw new Error('Release checksum is missing; refusing to install an unverified update.');

  const installerPath = path.join(updatesDir, update.asset.name);
  await downloadFile(update.asset.url, installerPath, onProgress);

  const checksumText = (await requestBuffer(update.checksumAsset.url)).toString('utf8').trim();
  const expected = checksumText.split(/\s+/)[0]?.toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(expected || '')) throw new Error('Release checksum is invalid.');

  const actual = await sha256File(installerPath);
  if (actual !== expected) {
    await fsp.rm(installerPath, { force: true });
    throw new Error('Downloaded update failed SHA-256 verification.');
  }

  return { installerPath, sha256: actual };
}

function installUpdate(platform, installerPath, options = {}) {
  if (platform === 'win32') {
    const child = spawn(installerPath, [], {
      detached: true,
      stdio: 'ignore',
      windowsHide: false
    });
    child.unref();
    return { launched: true };
  }

  if (platform === 'linux') {
    // Always relaunch the canonical system-installed binary. Reusing process.execPath
    // can reopen an older AppImage after the .deb was successfully upgraded.
    const relaunchPath = '/opt/MCP Bridge/mcp-bridge';
    const script = [
      'pkexec /usr/bin/apt-get install -y "$1"',
      'rc=$?',
      'if [ "$rc" -eq 0 ]; then',
      '  nohup "$2" >/dev/null 2>&1 &',
      'fi',
      'exit "$rc"'
    ].join('; ');
    const child = spawn('/bin/bash', ['-lc', script, '_', installerPath, relaunchPath], {
      detached: true,
      stdio: 'ignore'
    });
    child.unref();
    return { launched: true };
  }

  throw new Error('Automatic installation is not supported on this platform.');
}

module.exports = {
  compareVersions,
  checkForUpdate,
  downloadAndVerify,
  installUpdate
};
