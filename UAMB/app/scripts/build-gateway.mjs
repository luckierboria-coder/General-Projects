import { build } from 'esbuild';
import { copyFile, cp, rename } from 'node:fs/promises';

await build({
  entryPoints: ['gateway.mjs', 'bundled/local-mcp/server.js'],
  outbase: '.', outdir: 'dist/gateway', bundle: true, external: ['zod'], platform: 'node',
  format: 'esm', target: 'node22', legalComments: 'eof',
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" }
});
await cp('node_modules/zod', 'dist/gateway/node_modules/zod', { recursive: true });
await rename('dist/gateway/gateway.js', 'dist/gateway/gateway.mjs');
await copyFile('bundled/local-mcp/package.json', 'dist/gateway/bundled/local-mcp/package.json');
await copyFile('LICENSE', 'dist/gateway/LICENSE');
