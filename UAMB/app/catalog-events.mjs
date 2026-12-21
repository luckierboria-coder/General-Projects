import {
  SubscribeRequestSchema, UnsubscribeRequestSchema, ResourceUpdatedNotificationSchema,
  ResourceListChangedNotificationSchema, PromptListChangedNotificationSchema,
  McpError, ErrorCode
} from '@modelcontextprotocol/sdk/types.js';

function reject() {
  throw new McpError(ErrorCode.InvalidParams, 'Subscription unavailable');
}

// State belongs to one inbound session. A peer may publish the same URI under several aliases.
export function catalogEvents(server, resolve, refresh) {
  const subscriptions = new Map();
  const active = new Map();
  const capabilities = { resources: {}, prompts: {} };
  let queue = Promise.resolve();
  function serial(fn) {
    const next = queue.then(fn);
    queue = next.catch(() => {});
    return next;
  }

  function matching(plugin, target) {
    return [...subscriptions.values()].some(s => s.plugin === plugin && s.target === target);
  }

  async function change(uri, adding, signal) {
    if (!adding) {
      const sub = subscriptions.get(uri);
      if (!sub) reject();
      subscriptions.delete(uri);
      const state = active.get(sub.plugin);
      if (state && !matching(sub.plugin, sub.target)) {
        await state.client.unsubscribeResource({ uri: sub.target }, { signal, timeout: 5000 }).catch(() => {});
      }
      return {};
    }
    if (subscriptions.has(uri)) {
      if (!active.has(subscriptions.get(uri).plugin)) reject();
      return {};
    }
    if (subscriptions.size >= 64) reject();
    const { route: { plugin, entry }, target } = resolve(uri);
    const state = active.get(plugin);
    if (!entry.subscribe || !state?.catalog.has(entry) ||
        !state.client.getServerCapabilities()?.resources?.subscribe) reject();
    if (!matching(plugin, target)) {
      try {
        await state.client.subscribeResource({ uri: target }, { signal, timeout: 5000 });
      } catch { reject(); }
    }
    if (signal.aborted || active.get(plugin) !== state) reject();
    subscriptions.set(uri, { plugin, target, entry });
    return {};
  }

  function install() {
    if (!capabilities.resources.subscribe) return;
    for (const [schema, adding] of [[SubscribeRequestSchema, true], [UnsubscribeRequestSchema, false]]) {
      server.setRequestHandler(schema, async ({ params }, { signal }) => {
        if (adding) {
          const { route } = resolve(params.uri);
          if (!route.entry.subscribe) reject();
          // Reconnect outside the queue: restoration itself runs inside it.
          if (!active.has(route.plugin)) {
            try { await route.plugin.ready(); } catch { reject(); }
          }
        }
        return serial(() => change(params.uri, adding, signal));
      });
    }
  }

  function bind(plugin, state, initial) {
    active.set(plugin, state);
    const { client } = state;
    const caps = client.getServerCapabilities();
    const current = () => active.get(plugin) === state;
    if (initial) {
      for (const entry of plugin.item.catalog) {
        const group = entry.kind === 'prompt' ? 'prompts' : 'resources';
        if (caps[group]?.listChanged) capabilities[group].listChanged = true;
        if (entry.subscribe && caps.resources?.subscribe) capabilities.resources.subscribe = true;
      }
    }

    client.setNotificationHandler(ResourceUpdatedNotificationSchema, async ({ params }) => {
      if (!current()) return;
      for (const [uri, sub] of subscriptions) {
        if (current() && sub.plugin === plugin && sub.target === params.uri && state.catalog.has(sub.entry)) {
          await server.sendResourceUpdated({ uri }).catch(() => {});
        }
      }
    });

    // Merge bursts, but run another scan when a change arrives during discovery.
    let pending = false;
    let dirty = false;
    function schedule() {
      if (!current()) return;
      dirty = true;
      if (pending) return;
      pending = true;
      serial(async () => {
        dirty = false;
        if (!current()) return;
        await refresh(plugin, state, current);
        for (const [uri, sub] of subscriptions) {
          if (current() && sub.plugin === plugin && !state.catalog.has(sub.entry)) {
            subscriptions.delete(uri);
            if (!matching(plugin, sub.target)) {
              await client.unsubscribeResource({ uri: sub.target }, { timeout: 3000 }).catch(() => {});
            }
          }
        }
      }).finally(() => {
        pending = false;
        if (dirty) schedule();
      }).catch(() => {});
    }
    if (caps.resources?.listChanged) client.setNotificationHandler(ResourceListChangedNotificationSchema, schedule);
    if (caps.prompts?.listChanged) client.setNotificationHandler(PromptListChangedNotificationSchema, schedule);
  }

  function watch(plugin, state) {
    bind(plugin, state, true);
    let retry;
    let lastAttempt = -Infinity;
    plugin.onShutdown = () => {
      clearTimeout(retry);
      active.delete(plugin);
      for (const [uri, sub] of subscriptions) {
        if (sub.plugin === plugin) subscriptions.delete(uri);
      }
    };
    plugin.onDisconnect = client => {
      if (active.get(plugin)?.client !== client) return;
      active.delete(plugin);
      if ([...subscriptions.values()].some(s => s.plugin === plugin)) {
        // Avoid a tight restart loop if an approved peer repeatedly crashes.
        const delay = Math.max(300, lastAttempt + 10000 - Date.now());
        retry = setTimeout(() => {
          if (![...subscriptions.values()].some(s => s.plugin === plugin)) return;
          lastAttempt = Date.now();
          Promise.resolve().then(() => plugin.ready()).catch(() => {});
        }, delay);
        retry.unref();
      }
    };
    plugin.onReconnect = next => serial(async () => {
      clearTimeout(retry);
      bind(plugin, next, false);
      const current = () => active.get(plugin) === next;
      await refresh(plugin, next, current, true);
      const restored = new Set();
      for (const [uri, sub] of subscriptions) {
        if (sub.plugin !== plugin || !current()) continue;
        if (!next.catalog.has(sub.entry) || !next.client.getServerCapabilities()?.resources?.subscribe) {
          subscriptions.delete(uri);
          continue;
        }
        if (!restored.has(sub.target)) {
          try {
            await next.client.subscribeResource({ uri: sub.target }, { timeout: 5000 });
            restored.add(sub.target);
          } catch {
            if (current()) subscriptions.delete(uri);
            continue;
          }
        }
        // A change may have occurred while disconnected. Ask the client to re-read.
        if (current()) await server.sendResourceUpdated({ uri }).catch(() => {});
      }
    });
  }
  return { capabilities, install, watch };
}
