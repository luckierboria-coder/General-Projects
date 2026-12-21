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
  const authorize = mounts ? clientRoots(server, mounts) : undefined;
  const progress = progressScope();
  const plugins = [];
  const routes = new Map();
  const builtin = [];

  for (const item of registry) {
    const tools = item.tools.filter(name => allowed.includes('@' + item.name + '.' + name));
    const catalog = item.catalog.filter(entry => allowed.includes(catalogGrant(item.name, entry)));
    if (!tools.length && !catalog.length) continue;
    const plugin = new Plugin({ ...item, tools, catalog }, info, () => server.sendToolListChanged());
    plugins.push(plugin);
    for (const name of tools) {
      routes.set('ext_' + item.name + '__' + name, { plugin, name });
    }
  }
  if (hasTools) server.setRequestHandler(ListToolsRequestSchema, async (_, extra) => {
    const permit = authorize && await authorize(extra);
    const tools = builtin.filter(tool => !permit || permit(routes.get(tool.name).namespace));
    for (const plugin of plugins) {
      if (!plugin.item.tools.length) continue;
      try {
        const { client } = await plugin.ready();
        const available = await plugin.directory.list(client);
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
    return { tools };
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
        const { client } = await route.plugin.ready();
        result = await route.plugin.directory.call(client, route.name, args, extra.signal, extra.onprogress);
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
  server.onclose = () => Promise.allSettled(plugins.map(plugin => plugin.close()));
  return {
    server,
    async connect(transport) {
      await attachCatalog(server, plugins, progress);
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
