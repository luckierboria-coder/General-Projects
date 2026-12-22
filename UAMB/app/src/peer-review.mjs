// Inspection only. Do not start the registered programs or return their arguments.
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { loadRegistry } from '../registry.mjs';

async function review(file) {
  if (!file) return { status: 'unset' };
  let digest;
  try {
    const info = await stat(file);
    if (!info.isFile() || info.size > 65536) return { status: 'malformed' };
    digest = createHash('sha256').update(await readFile(file)).digest('hex');
  } catch {
    return { status: 'unreadable' };
  }
  try {
    const entries = await loadRegistry(file, digest);
    const peers = entries.map(item => ({
      name: item.name, tools: item.tools, sha256: item.sha256, argumentCount: item.args.length,
      catalog: item.catalog.map(({ kind, alias, subscribe }) => ({ kind, alias, subscribe })),
      mount: item.root?.mount, sampling: !!item.sampling, form: !!item.form
    }));
    return { status: 'review', digest, peers };
  } catch (error) {
    if (error.message === 'Registry approval mismatch') return { status: 'stale' };
    if (error.code?.startsWith('E') || error.message === 'Unapproved server entry') {
      return { status: 'entry' };
    }
    return { status: 'malformed' };
  }
}

console.log(JSON.stringify(await review(process.env.UAMB_REGISTRY_PATH)));
