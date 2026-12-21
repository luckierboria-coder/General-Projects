import { clientRoots } from './client-roots.mjs';
import { progressScope } from './progress.mjs';
import { attachCatalog, catalogGrant } from './catalog.mjs';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { ListToolsRequestSchema, CallToolRequestSchema, LoggingLevelSchema, SetLevelRequestSchema } from '@modelcontextprotocol/sdk/types.js';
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
  const active = new Set();
  const stopWorkers = () => Promise.allSettled([...active].map(worker => worker.close()));
  const authorize = mounts ? clientRoots(server, mounts, stopWorkers) : undefined;

  // A Roots-bound worker never survives its originating request. In particular
  // no previous process can supply cached data after a silent client withdrawal.
  async function withWorker(plugin, permit, signal, work) {
    const { root } = plugin.item;
    if (!root) return work(plugin, (await plugin.ready()).client);
    if (!permit(root.mount) || active.size >= 4) throw Error('Root unavailable');
    const worker = new Plugin(plugin.item, info, async () => {}, permit);
    active.add(worker);
    const cancel = () => { worker.close().catch(() => {}); };
    signal.addEventListener('abort', cancel, { once: true });
    let result;
    try {
      const { client } = await worker.ready();
      if (!permit(root.mount)) throw Error('Root withdrawn');
      result = await work(worker, client);
    } finally {
      signal.removeEventListener('abort', cancel);
      try { await worker.close(); } finally { active.delete(worker); }
    }
    if (!permit(root.mount)) throw Error('Root withdrawn');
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
    const config = { ...item, tools, catalog };
    const plugin = item.root ? { item: config } : new Plugin(config, info, () => server.sendToolListChanged());
    plugins.push(plugin);
    for (const name of tools) {
      routes.set('ext_' + item.name + '__' + name, { plugin, name });
    }
  }
  if (hasTools) server.setRequestHandler(ListToolsRequestSchema, async (_, extra) => {
    const permit = authorize && await authorize(extra);
    const tools = builtin.filter(tool => !permit || permit(routes.get(tool.name).namespace));
    for (const plugin of plugins) {
      if (!plugin.item.tools.length || (plugin.item.root && !permit(plugin.item.root.mount))) continue;
      try {
        const available = await withWorker(plugin, permit, extra.signal,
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
  if (hasTools) server.setRequestHandler(CallToolRequestSchema, progress(async ({ params }, extra) => {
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
        result = await withWorker(route.plugin, permit, extra.signal, (worker, client) =>
          worker.directory.call(client, route.name, args, extra.signal,
            permit && extra.onprogress ? event => {
              if (permit(worker.item.root.mount)) extra.onprogress(event);
            } : extra.onprogress));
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
  }));
  const persistent = plugins.filter(plugin => !plugin.item.root);
  server.onclose = () => Promise.allSettled([stopWorkers(), ...persistent.map(plugin => plugin.close())]);
  return {
    server,
    async connect(transport) {
      await attachCatalog(server, persistent, progress);
      return server.connect(transport);
    },
    close: () => server.close(),
    registerTool(name, { description, inputSchema, namespace }, handler) {
      if (routes.has(name)) throw Error('Duplicate tool name');
      builtin.push({ name, description, inputSchema: z.toJSONSchema(inputSchema, { target: 'draft-7' }) });
      const operation = ['file_info', 'read_file', 'list_files', 'search_files', 'terminal', 'check_js']
        .find(kind => name.endsWith('_' + kind)) ?? 'builtin';
      routes.set(name, { handler, schema: inputSchema, operation, namespace });
    }
  };
}
