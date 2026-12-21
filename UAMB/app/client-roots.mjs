import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { RootsListChangedNotificationSchema } from '@modelcontextprotocol/sdk/types.js';

// Compare only against trusted mounts. Never probe client-supplied filesystem paths.
function localPath(uri) {
  if (uri.length > 16384 || !uri.startsWith('file:///') || /[?#\\\0]/.test(uri)) return;
  const url = new URL(uri);
  if (url.host || url.pathname.startsWith('//')) return;
  const value = fileURLToPath(url);
  if (value.includes('\0') || !path.isAbsolute(value)) return;
  return value.endsWith(path.sep) ? value.slice(0, -1) : value;
}

export function clientRoots(server, mounts, invalidate) {
  let revision = 0;
  server.setNotificationHandler(RootsListChangedNotificationSchema, async () => {
    if (!server.getClientCapabilities()?.roots) return;
    revision++;
    invalidate();
    await server.sendToolListChanged();
  });

  // Each discovery or invocation has its own reverse request. No cached grants,
  // even for clients that do not implement change notifications.
  return async ({ requestId, signal }) => {
    const current = revision;
    const matched = new Set();
    if (server.getClientCapabilities()?.roots) {
      try {
        const { roots } = await server.listRoots({}, { relatedRequestId: requestId, signal, timeout: 5000 });
        if (roots.length > 128) throw Error('Too many roots');
        const paths = new Set(roots.map(root => localPath(root.uri)));
        for (const [namespace, base] of mounts) {
          if (paths.has(base)) matched.add(namespace);
        }
      } catch { /* Malformed or unavailable response grants no access. */ }
    }
    return namespace => !signal.aborted && current === revision && matched.has(namespace);
  };
}
