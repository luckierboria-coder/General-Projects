import { catalogEvents } from './catalog-events.mjs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { z } from 'zod';
import {
  ListResourcesRequestSchema, ListResourceTemplatesRequestSchema, ReadResourceRequestSchema,
  ListPromptsRequestSchema, GetPromptRequestSchema, ErrorCode, McpError
} from '@modelcontextprotocol/sdk/types.js';

export const catalogSpec = z.array(z.strictObject({
  kind: z.enum(['resource', 'template', 'prompt', 'file']),
  subscribe: z.boolean().default(false),
  alias: z.string().regex(/^[a-z][a-z0-9_-]{0,39}$/),
  target: z.string().min(1).max(2048)
})).max(32).default([]);

export function catalogGrant(name, item) {
  return '@' + name + ':' + item.kind + ':' + item.alias;
}

export function validateCatalog(item) {
  const seen = new Set();
  for (const entry of item.catalog) {
    const grant = catalogGrant(item.name, entry);
    if (seen.has(grant)) throw Error('Duplicate catalog grant');
    seen.add(grant);
    const { kind, target } = entry;
    if (kind === 'prompt' && entry.subscribe) throw Error('Prompts cannot be subscribed');
    if (kind === 'file') {
      if (!target.startsWith('file:///') || target.startsWith('file:////') ||
          pathToFileURL(fileURLToPath(target)).href !== target) throw Error('Expected canonical local file URI');
    } else if (kind === 'prompt') {
      if (!/^[a-zA-Z0-9_.-]{1,128}$/.test(target)) throw Error('Invalid prompt name');
    } else {
      const base = kind === 'template' ? target.slice(0, -4) : target;
      if ((kind === 'template' && (!target.endsWith('/{id}') || /[?#]/.test(base))) ||
          /[{}\s]/.test(base) || !URL.canParse(base)) throw Error('Invalid catalog URI');
    }
  }
}

const kinds = {
  resource: ['listResources', 'resources', 'uri'],
  template: ['listResourceTemplates', 'resourceTemplates', 'uriTemplate'],
  file: ['listResourceTemplates', 'resourceTemplates', 'uriTemplate'],
  prompt: ['listPrompts', 'prompts', 'name']
};

// Only export reviewed entries that the peer actually advertises.
export async function discover(client, item) {
  const found = new Map();
  const capabilities = client.getServerCapabilities();
  const signal = AbortSignal.timeout(8000);
  await Promise.all(Object.entries(kinds).map(async ([kind, [method, key, field]]) => {
    const wanted = item.catalog.filter(entry => entry.kind === kind);
    if (!wanted.length || !capabilities?.[kind === 'prompt' ? 'prompts' : 'resources']) return;
    let cursor;
    for (let page = 0; page < 8; page++) {
      if (signal.aborted) return;
      const result = await client[method]({ cursor }, { timeout: 5000, signal }).catch(() => null);
      if (!result) return;
      for (const peer of result[key]) {
        for (const entry of wanted) {
          if (kind === 'file') {
            if (peer.uriTemplate === 'file://{+path}') found.set(entry, { name: entry.alias });
          } else if (entry.target === peer[field]) found.set(entry, peer);
        }
      }
      cursor = result.nextCursor;
      if (!cursor || wanted.every(entry => found.has(entry))) break;
    }
  }));
  return found;
}

function byName([a], [b]) {
  return a.localeCompare(b);
}

function deny() {
  throw new McpError(ErrorCode.InvalidParams, 'Unknown or inaccessible catalog entry');
}

export async function attachCatalog(server, plugins, progress) {
  const resources = new Map(), templates = new Map(), prompts = new Map();
  function resolve(uri) {
    let route = resources.get(uri);
    let target = route?.entry.target;
    if (!route) {
      const slash = uri.lastIndexOf('/');
      const id = uri.slice(slash + 1);
      route = templates.get(uri.slice(0, slash));
      if (!route || !/^[a-zA-Z0-9_-]{1,128}$/.test(id)) deny();
      target = route.entry.target.replace('{id}', id);
    }
    return { route, target };
  }

  function replace(plugin, catalog) {
    for (const map of [resources, templates, prompts]) {
      for (const [key, route] of map) if (route.plugin === plugin) map.delete(key);
    }
    const name = plugin.item.name;
    for (const [entry, peer] of catalog) {
      const publicName = 'ext_' + name + '__' + entry.kind + '__' + entry.alias;
      const route = { plugin, entry, peer: { ...peer, name: publicName } };
      const uri = 'uamb://' + name + '/' + entry.kind + '/' + entry.alias;
      if (entry.kind === 'prompt') prompts.set('ext_' + name + '__' + entry.alias, route);
      else if (entry.kind === 'template') templates.set(uri, route);
      else resources.set(uri, route);
    }
  }

  const snapshot = map => JSON.stringify([...map].sort(byName).map(([key, r]) => [key, r.peer]));
  const events = catalogEvents(server, resolve, async (plugin, state, current, reconnect) => {
    const catalog = reconnect ? state.catalog : await discover(state.client, plugin.item);
    if (!current()) return;
    const before = snapshot(resources) + snapshot(templates);
    const oldPrompts = snapshot(prompts);
    state.catalog = catalog;
    replace(plugin, catalog);
    if (events.capabilities.resources.listChanged && before !== snapshot(resources) + snapshot(templates)) {
      await server.sendResourceListChanged().catch(() => {});
    }
    if (events.capabilities.prompts.listChanged && oldPrompts !== snapshot(prompts)) {
      await server.sendPromptListChanged().catch(() => {});
    }
  });

  await Promise.all(plugins.filter(p => p.item.catalog.length).map(async plugin => {
    try {
      const state = await plugin.ready();
      replace(plugin, state.catalog);
      events.watch(plugin, state);
    } catch {
      console.error('Catalog unavailable: ' + plugin.item.name);
    }
  }));

  if (resources.size || templates.size || events.capabilities.resources.listChanged) {
    server.registerCapabilities({ resources: events.capabilities.resources });
    events.install();
    server.setRequestHandler(ListResourcesRequestSchema, async () => ({
      resources: Array.from([...resources].sort(byName), ([uri, { peer }]) => ({ ...peer, uri }))
    }));
    server.setRequestHandler(ListResourceTemplatesRequestSchema, async () => ({
      resourceTemplates: Array.from([...templates].sort(byName), ([uri, { peer }]) => ({ ...peer, uriTemplate: uri + '/{id}' }))
    }));
    server.setRequestHandler(ReadResourceRequestSchema, progress(async ({ params: { uri } }, { signal, onprogress }) => {
      const { route, target } = resolve(uri);
      try {
        const { client, catalog } = await route.plugin.ready();
        if (!catalog.has(route.entry)) deny();
        const result = await client.readResource({ uri: target }, { signal, onprogress, timeout: 15000 });
        if (resolve(uri).route.entry !== route.entry) deny();
        if (result.contents.some(part => part.uri !== target)) deny();
        return { contents: result.contents.map(part => ({ ...part, uri })) };
      } catch { deny(); }
    }));
  }
  if (prompts.size || events.capabilities.prompts.listChanged) {
    server.registerCapabilities({ prompts: events.capabilities.prompts });
    server.setRequestHandler(ListPromptsRequestSchema, async () => ({
      prompts: Array.from([...prompts].sort(byName), ([name, { peer }]) => ({ ...peer, name }))
    }));
    server.setRequestHandler(GetPromptRequestSchema, progress(async ({ params }, { signal, onprogress }) => {
      const route = prompts.get(params.name);
      if (!route) deny();
      try {
        const { client, catalog } = await route.plugin.ready();
        const peer = catalog.get(route.entry);
        if (!peer) deny();
        const args = params.arguments ?? {};
        const fields = peer.arguments ?? [];
        if (Object.keys(args).some(key => !fields.some(field => field.name === key)) ||
            fields.some(field => field.required && !Object.hasOwn(args, field.name))) deny();
        const result = await client.getPrompt({ name: route.entry.target, arguments: args }, { signal, onprogress, timeout: 15000 });
        if (prompts.get(params.name)?.entry !== route.entry) deny();
        return {
          ...result,
          messages: result.messages.map(message => {
            const content = message.content;
            if (content.type !== 'resource' && content.type !== 'resource_link') return message;
            const resource = content.resource ?? content;
            const match = [...resources].find(([, r]) => r.plugin === route.plugin && r.entry.target === resource.uri);
            if (!match) deny();
            const mapped = { ...resource, uri: match[0] };
            return { ...message, content: content.resource ? { ...content, resource: mapped } : mapped };
          })
        };
      } catch { deny(); }
    }));
  }
}
