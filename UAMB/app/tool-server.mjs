import { samplingRelay } from './sampling.mjs';
import { formRelay, supportsForm } from './elicitation.mjs';
import { clientRoots } from './client-roots.mjs';
import { progressScope } from './progress.mjs';
import { attachCatalog, catalogGrant } from './catalog.mjs';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { EmptyResultSchema, ListToolsRequestSchema, CallToolRequestSchema, LoggingLevelSchema, SetLevelRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { Plugin } from './registry.mjs';

const unavailable = () => ({ isError: true, content: [{ type: 'text', text: 'Tool unavailable or denied' }] });

export function toolServer(info, registry, allowed, audit = () => {}, mounts) {
  const hasTools = allowed.some(grant => !grant.includes(':'));
  const dynamic = !!mounts || registry.some(item => item.tools.some(name => allowed.includes('@' + item.name + '.' + name)));
  const server = new Server(info, { capabilities: hasTools ? { logging: {}, tools: dynamic ? { listChanged: true } : {} } : {} });
  // One server per session. Clients receive no notifications until they set a level.
  let minimum = Infinity;
  if (hasTools) server.setRequestHandler(SetLevelRequestSchema, ({ params }) => {
    minimum = LoggingLevelSchema.options.indexOf(params.level);
    return {};
  });
  let reverseChannelReady = false;
  const active = new Set();
  const stopWorkers = () => Promise.allSettled([...active].map(worker => worker.close()));
  const authorize = mounts ? clientRoots(server, mounts, stopWorkers) : undefined;

  const supported = item => (!item.form || supportsForm(server)) &&
    (!item.sampling || !!server.getClientCapabilities()?.sampling);
  // A Roots-bound or interactive worker never survives its originating request. In particular
  // no previous process can supply cached data after a silent client withdrawal.
  async function withWorker(plugin, permit, extra, work, args) {
    const { signal } = extra;
    const { root, form, sampling } = plugin.item;
    if (!root && !form && !sampling) return work(plugin, (await plugin.ready()).client);
    if (signal.aborted || (root && !permit(root.mount)) || !supported(plugin.item) ||
        active.size >= 4) throw Error('Worker unavailable');
    // SDK 1.32 ignores cancellation for reverse request id 0. Probe the
    // channel before the first reverse call so a prompt always has a cancellable id.
    if ((form || sampling) && args && !reverseChannelReady) {
      await extra.sendRequest({ method: 'ping' }, EmptyResultSchema, { signal, timeout: 5000 });
      reverseChannelReady = true;
      if (signal.aborted || (root && !permit(root.mount)) || active.size >= 4) throw Error('Worker unavailable');
    }
    const relay = sampling ? samplingRelay(plugin.item, extra, permit) :
      form && formRelay(plugin.item, extra, permit);
    const worker = new Plugin(plugin.item, info, async () => {}, permit, relay);
    active.add(worker);
    const cancel = () => { worker.close().catch(() => {}); };
    signal.addEventListener('abort', cancel, { once: true });
    let result;
    try {
      const { client } = await worker.ready();
      if (root && !permit(root.mount)) throw Error('Root withdrawn');
      if (args) relay?.start(args);
      result = await work(worker, client);
      if (args && relay && !relay.accepted()) result = unavailable();
    } finally {
      signal.removeEventListener('abort', cancel);
      try { await worker.close(); } finally { active.delete(worker); }
    }
    if (root && !permit(root.mount)) throw Error('Root withdrawn');
    return result;
  }
  const progress = progressScope();
  const plugins = [];
  const routes = new Map();
  const builtin = [];

  for (const item of registry) {
    const tools = item.tools.filter(name => allowed.includes('@' + item.name + '.' + name));
    const catalog = item.catalog.filter(entry => allowed.includes(catalogGrant(item.name, entry)));
    if (!tools.length && !catalog.length) continue;
    if (item.root && !allowed.includes(item.root.mount)) continue;
    if (item.sampling && !allowed.includes('@sampling:' + item.name)) continue;
    const config = { ...item, tools, catalog };
    const plugin = item.root || item.form || item.sampling ? { item: config } : new Plugin(config, info, () => server.sendToolListChanged());
    plugins.push(plugin);
    for (const name of tools) {
      routes.set('ext_' + item.name + '__' + name, { plugin, name });
    }
  }
  if (hasTools) server.setRequestHandler(ListToolsRequestSchema, async (_, extra) => {
    const permit = authorize && await authorize(extra);
    const tools = builtin.filter(tool => !permit || permit(routes.get(tool.name).namespace));
    for (const plugin of plugins) {
      if (!supported(plugin.item) || !plugin.item.tools.length || (plugin.item.root && !permit(plugin.item.root.mount))) continue;
      try {
        const available = await withWorker(plugin, permit, extra,
          (worker, client) => worker.directory.list(client));
        for (const [name, inputSchema] of available) {
          tools.push({
            name: 'ext_' + plugin.item.name + '__' + name,
            description: 'Approved external tool ' + plugin.item.name + '/' + name,
            inputSchema
          });
        }
      } catch {
        console.error('Unavailable MCP server: ' + plugin.item.name);
      }
    }
    return { tools: !permit ? tools : tools.filter(tool => {
      const route = routes.get(tool.name);
      return permit(route.namespace ?? route.plugin.item.root.mount);
    }) };
  });
  const pendingCalls = new Set();
  let closing = false;
  const interrupted = () => ({ isError: true, content: [{ type: 'text',
    text: 'Sharing stopped. Outcome unknown. Check before retrying.' }] });
  const invoke = progress(async ({ params }, extra) => {
    const route = routes.get(params.name);
    const args = params.arguments ?? {};
    let result;
    try {
      if (!route) result = unavailable();
      else if (route.handler) {
        const parsed = route.schema.parse(args);
        const permit = authorize && await authorize(extra);
        if (permit && !permit(route.namespace)) result = unavailable();
        else {
          result = await route.handler(parsed, extra);
          if (permit && !permit(route.namespace)) result = unavailable();
        }
      } else {
        const permit = authorize && await authorize(extra);
        result = await withWorker(route.plugin, permit, extra, (worker, client) =>
          worker.directory.call(client, route.name, args, extra.signal,
            permit && extra.onprogress ? event => {
              if (permit(worker.item.root.mount)) extra.onprogress(event);
            } : extra.onprogress, worker.relay ? 60000 : 15000), args);
      }
    } catch { result = unavailable(); }
    // Derive categories only from registered routes, never from untrusted request text.
    const operation = !route ? 'unknown' : route.plugin ? 'external' : route.operation;
    const outcome = extra.signal.aborted ? 'cancelled' : result.isError ? 'failed' : 'ok';
    const data = { at: new Date().toISOString(), operation, outcome };
    const level = outcome === 'ok' ? 'info' : 'warning';
    audit(data);
    if (!extra.signal.aborted && LoggingLevelSchema.options.indexOf(level) >= minimum) {
      try {
        await extra.sendNotification({ method: 'notifications/message', params: { level, logger: 'uamb', data } });
      } catch { /* A disconnected log subscriber must not change a tool result. */ }
    }
    return result;
  });
  if (hasTools) server.setRequestHandler(CallToolRequestSchema, async (request, extra) => {
    if (closing) return interrupted();
    const stop = Promise.withResolvers();
    pendingCalls.add(stop);
    try { return await Promise.race([invoke(request, extra), stop.promise]); }
    finally { pendingCalls.delete(stop); }
  });
  const persistent = plugins.filter(plugin => !plugin.item.root && !plugin.item.form && !plugin.item.sampling);
  server.onclose = () => Promise.allSettled([stopWorkers(), ...persistent.map(plugin => plugin.close())]);
  return {
    server,
    async connect(transport) {
      await attachCatalog(server, persistent, progress);
      return server.connect(transport);
    },
    async close() {
      closing = true;
      if (pendingCalls.size) {
        // Give the SDK a turn to flush terminal errors before closing HTTP streams.
        for (const stop of pendingCalls) stop.resolve(interrupted());
        await new Promise(resolve => setImmediate(resolve));
      }
      await server.close();
    },
    registerTool(name, { description, inputSchema, namespace }, handler) {
      if (routes.has(name)) throw Error('Duplicate tool name');
      builtin.push({ name, description, inputSchema: z.toJSONSchema(inputSchema, { target: 'draft-7' }) });
      const operation = ['file_info', 'read_file', 'list_files', 'search_files', 'terminal', 'check_js']
        .find(kind => name.endsWith('_' + kind)) ?? 'builtin';
      routes.set(name, { handler, schema: inputSchema, operation, namespace });
    }
  };
}
