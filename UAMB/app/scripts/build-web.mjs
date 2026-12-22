// Build after build:gateway. The paired native host and gateway travel together.
import { build } from 'esbuild';
import { cp, mkdir, readFile, writeFile, readdir } from 'node:fs/promises';

const out = 'dist/uamb-web';
await mkdir(out, { recursive: true });
await cp('dist/gateway', out, { recursive: true });
await cp('web', out + '/web', { recursive: true });
const { metafile } = await build({
  entryPoints: ['web/native-host.mjs'], outfile: out + '/web/native-host.mjs',
  platform: 'node', format: 'esm', bundle: true, target: 'node24', external: ['zod'],
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  metafile: true, legalComments: 'eof'
});
let notices = await readFile(out + '/THIRD_PARTY.txt', 'utf8');
const dirs = new Set(Object.keys(metafile.inputs)
  .map(file => file.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)/)?.[1]).filter(Boolean));
for (const dir of dirs) {
  if (notices.split('\n').includes(dir)) continue;
  const license = (await readdir(dir)).find(name => /^licen[cs]e(\.|$)/i.test(name));
  if (!license) throw Error('License missing for ' + dir);
  notices += '\n' + dir + '\n' + await readFile(dir + '/' + license, 'utf8');
}
await writeFile(out + '/THIRD_PARTY.txt', notices);
await cp('web/README.md', out + '/START-HERE.md');
