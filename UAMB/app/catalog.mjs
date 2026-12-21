import { fileURLToPath, pathToFileURL } from 'node:url';
import { z } from 'zod';
import {
  ListResourcesRequestSchema, ListResourceTemplatesRequestSchema, ReadResourceRequestSchema,
  ListPromptsRequestSchema, GetPromptRequestSchema, ErrorCode, McpError
} from '@modelcontextprotocol/sdk/types.js';

export const catalogSpec = z.array(z.strictObject({
  kind: z.enum(['resource', 'template', 'prompt', 'file']),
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

export async function attachCatalog(server, plugins) {
  const resources = new Map(), templates = new Map(), prompts = new Map();
  await Promise.all(plugins.filter(p => p.item.catalog.length).map(async plugin => {
    try {
      const { catalog } = await plugin.ready();
      const name = plugin.item.name;
      for (const [entry, peer] of catalog) {
        const publicName = 'ext_' + name + '__' + entry.kind + '__' + entry.alias;
        const route = { plugin, entry, peer: { ...peer, name: publicName } };
        const uri = 'uamb://' + name + '/' + entry.kind + '/' + entry.alias;
        if (entry.kind === 'prompt') prompts.set('ext_' + name + '__' + entry.alias, route);
        else if (entry.kind === 'resource' || entry.kind === 'file') resources.set(uri, route);
        else templates.set(uri, route);
      }
    } catch {
      console.error('Catalog unavailable: ' + plugin.item.name);
    }
  }));

  if (resources.size || templates.size) {
    server.registerCapabilities({ resources: {} });
    server.setRequestHandler(ListResourcesRequestSchema, async () => ({
      resources: Array.from([...resources].sort(byName), ([uri, { peer }]) => ({ ...peer, uri }))
    }));
    server.setRequestHandler(ListResourceTemplatesRequestSchema, async () => ({
      resourceTemplates: Array.from([...templates].sort(byName), ([uri, { peer }]) => ({ ...peer, uriTemplate: uri + '/{id}' }))
    }));
    server.setRequestHandler(ReadResourceRequestSchema, async ({ params: { uri } }, { signal }) => {
      let route = resources.get(uri);
      let target = route?.entry.target;
      if (!route) {
        const slash = uri.lastIndexOf('/');
        const id = uri.slice(slash + 1);
        route = templates.get(uri.slice(0, slash));
        if (!route || !/^[a-zA-Z0-9_-]{1,128}$/.test(id)) deny();
        target = route.entry.target.replace('{id}', id);
      }
      try {
        const { client, catalog } = await route.plugin.ready();
        if (!catalog.has(route.entry)) deny();
        const result = await client.readResource({ uri: target }, { signal, timeout: 15000 });
        if (result.contents.some(part => part.uri !== target)) deny();
        return { contents: result.contents.map(part => ({ ...part, uri })) };
      } catch { deny(); }
    });
  }
  if (prompts.size) {
    server.registerCapabilities({ prompts: {} });
    server.setRequestHandler(ListPromptsRequestSchema, async () => ({
      prompts: Array.from([...prompts].sort(byName), ([name, { peer }]) => ({ ...peer, name }))
    }));
    server.setRequestHandler(GetPromptRequestSchema, async ({ params }, { signal }) => {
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
        const result = await client.getPrompt({ name: route.entry.target, arguments: args }, { signal, timeout: 15000 });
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
    });
  }
}
