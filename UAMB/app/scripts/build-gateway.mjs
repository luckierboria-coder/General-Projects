import { build } from 'esbuild';
import { copyFile, cp, rename, readFile, writeFile, readdir } from 'node:fs/promises';

const { metafile } = await build({
  metafile: true,
  entryPoints: ['gateway.mjs', 'bundled/local-mcp/server.js'],
  outbase: '.', outdir: 'dist/gateway', bundle: true, external: ['zod'], platform: 'node',
  format: 'esm', target: 'node22', legalComments: 'eof',
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" }
});
await cp('node_modules/zod', 'dist/gateway/node_modules/zod', { recursive: true });
await rename('dist/gateway/gateway.js', 'dist/gateway/gateway.mjs');
await copyFile('bundled/local-mcp/package.json', 'dist/gateway/bundled/local-mcp/package.json');
await copyFile('LICENSE', 'dist/gateway/LICENSE');
const packages = new Set(Object.keys(metafile.inputs)
  .map(file => file.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//)?.[1]).filter(Boolean));
const notices = [];
for (const dir of [...packages].sort()) {
  const license = (await readdir(dir)).find(name => /^licen[cs]e(\.|$)/i.test(name));
  if (!license) throw Error('Review license for ' + dir);
  notices.push(dir, await readFile(dir + '/' + license, 'utf8'));
}
await writeFile('dist/gateway/THIRD_PARTY.txt', notices.join('\n'));
await copyFile('GATEWAY.md', 'dist/gateway/README.md');
