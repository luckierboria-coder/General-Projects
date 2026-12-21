import { progressScope } from './progress.mjs';
import { attachCatalog, catalogGrant } from './catalog.mjs';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { ListToolsRequestSchema, CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { Plugin } from './registry.mjs';

const unavailable = () => ({ isError: true, content: [{ type: 'text', text: 'Tool unavailable or denied' }] });

export function toolServer(info, registry, allowed) {
  const hasTools = allowed.some(grant => !grant.includes(':'));
  const dynamic = registry.some(item => item.tools.some(name => allowed.includes('@' + item.name + '.' + name)));
  const server = new Server(info, { capabilities: hasTools ? { tools: dynamic ? { listChanged: true } : {} } : {} });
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
  if (hasTools) server.setRequestHandler(ListToolsRequestSchema, async () => {
    const tools = [...builtin];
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
    if (!route) return unavailable();
    const args = params.arguments ?? {};
    try {
      if (route.handler) return await route.handler(route.schema.parse(args), extra);
      const { client } = await route.plugin.ready();
      return await route.plugin.directory.call(client, route.name, args, extra.signal, extra.onprogress);
    } catch { return unavailable(); }
  }));
  server.onclose = () => Promise.allSettled(plugins.map(plugin => plugin.close()));
  return {
    server,
    async connect(transport) {
      await attachCatalog(server, plugins, progress);
      return server.connect(transport);
    },
    close: () => server.close(),
    registerTool(name, { description, inputSchema }, handler) {
      if (routes.has(name)) throw Error('Duplicate tool name');
      builtin.push({ name, description, inputSchema: z.toJSONSchema(inputSchema, { target: 'draft-7' }) });
      routes.set(name, { handler, schema: inputSchema });
    }
  };
}
