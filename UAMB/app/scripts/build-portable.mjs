// Local dashboard only. Run after build:web on the target OS with official Node 24.
import { build } from 'esbuild';
import { cp, mkdir, readFile, writeFile, rename, unlink, copyFile, readdir } from 'node:fs/promises';

const win = process.platform === 'win32';
if ((!win && process.platform !== 'linux') || process.arch !== 'x64' || !process.version.startsWith('v24.'))
  throw Error('Use x64 Node 24 on Windows or Linux');
const out = 'dist/UAMB', app = out + '/resources/app', runtime = out + '/resources/node-runtime';
await mkdir(out); // Never merge with a previously staged application.
await cp('node_modules/electron/dist', out, {recursive:true});
await unlink(out + '/resources/default_app.asar');
await rename(out + (win ? '/electron.exe' : '/electron'), out + (win ? '/UAMB.exe' : '/UAMB'));
await mkdir(runtime);
await copyFile(process.execPath, runtime + (win ? '/node.exe' : '/node'));
const license = await fetch('https://raw.githubusercontent.com/nodejs/node/' + process.version + '/LICENSE');
if (!license.ok) throw Error('Missing Node license');
await writeFile(runtime + '/LICENSE', await license.text());
await cp('dist/uamb-web', app, {recursive:true});
await mkdir(app + '/src/renderer', {recursive:true});
await writeFile(app + '/package.json', JSON.stringify({name:'uamb-local', productName:'UAMB Local',
  version:'0.7.2', main:'src/portable.js'}));
for (const file of ['portable.js','dashboard.js','desktop-gateway.js','desktop-web.js',
  'peer-approval.js','tool-sharing.js','renderer/desktop-gateway.js','renderer/automation.js','renderer/portable.css'])
  await copyFile('src/' + file, app + '/src/' + file);
await copyFile('src/portable-preload.js', app + '/src/preload.js');
const {metafile} = await build({metafile:true,entryPoints:['src/automation.mjs','src/workspace.mjs','src/job.mjs','src/peer-health.mjs','src/peer-review.mjs'], bundle:true, platform:'node',
  format:'esm', target:'node24', external:['zod'], outdir:app + '/src', outExtension:{'.js':'.mjs'},
  banner:{js:"import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);"},
  legalComments:'eof'});
const html = await readFile('src/renderer/index.html', 'utf8');
const panel = html.match(/<section class="card uamb-local"[\s\S]*?<\/section>/)?.[0];
if (!panel || !panel.includes('webSetup')) throw Error('Dashboard unavailable');
await writeFile(app + '/src/renderer/index.html', `<!doctype html><html lang="zh-CN"><head>
<meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; script-src 'self'">
<title>UAMB Local</title><link rel="stylesheet" href="portable.css"></head>
<body><header><strong>UAMB</strong><span>本地桌面预览 / Local desktop preview · 0.7.2</span></header>
${await readFile('src/renderer/automation.html','utf8')}
${panel.replace('关闭窗口会保留服务，退出应用时停止。','关闭窗口将停止共享。').replace('id="webSetup"', 'id="webSetup" open')}
<script src="automation.js"></script><script src="desktop-gateway.js"></script></body></html>`);
await copyFile('web/README.md', out + '/WEB.md');
await copyFile('PORTABLE.md', out + '/START-HERE.md');
let notices = await readFile(app + '/THIRD_PARTY.txt', 'utf8');
const dirs = new Set(Object.keys(metafile.inputs)
  .map(file => file.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)/)?.[1]).filter(Boolean));
for (const dir of dirs) {
  if (notices.split('\n').includes(dir)) continue;
  const license = dir === 'node_modules/isarray' ? 'README.md' : (await readdir(dir)).find(name => /^licen[cs]e(\.|$)/i.test(name));
  if (!license) throw Error('License missing for ' + dir);
  notices += '\n' + dir + '\n' + await readFile(dir + '/' + license, 'utf8');
}
await writeFile(app + '/THIRD_PARTY.txt', notices);
await copyFile('中文使用说明.md',out + '/中文使用说明.md');
