// One-shot Node helper. Never pass registry contents or worker diagnostics to Electron.
import { loadRegistry, Plugin } from '../registry.mjs';

async function probe(item) {
  const { name } = item;
  // A desktop check has no connected client to authorize a project root.
  if (item.root) return { name, status: 'roots' };
  const peer = new Plugin(item, { name: 'uamb-health', version: '1' });
  let timer;
  try {
    const check = async () => {
      const { client, catalog } = await peer.ready();
      const tools = await peer.directory.list(client);
      await client.ping({ timeout: 2500 });
      return tools.length === item.tools.length && catalog.size === item.catalog.length
        ? 'ready' : 'missing';
    };
    const status = await Promise.race([check(), new Promise(resolve => {
      timer = setTimeout(() => resolve('timeout'), 12000);
    })]);
    return { name, status };
  } catch {
    return { name, status: 'offline' };
  } finally {
    clearTimeout(timer);
    await peer.close();
  }
}

async function inspect() {
  const { UAMB_REGISTRY_PATH: file, UAMB_REGISTRY_SHA256: approval } = process.env;
  if (!file || !approval) return { status: 'unset' };
  try {
    const entries = await loadRegistry(file, approval);
    const peers = await Promise.all(entries.map(probe));
    // Do not publish stale successes if approval changed during discovery.
    await loadRegistry(file, approval);
    return { status: 'checked', peers };
  } catch {
    return { status: 'invalid' };
  }
}

console.log(JSON.stringify(await inspect()));
