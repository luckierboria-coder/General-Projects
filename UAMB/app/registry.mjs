import { samplingSpec } from './sampling.mjs';
import { formSpec } from './elicitation.mjs';
import { catalogSpec, discover, validateCatalog } from './catalog.mjs';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { ToolDirectory } from './tool-directory.mjs';
import { pathToFileURL } from 'node:url';
import { CreateMessageRequestSchema, ElicitRequestSchema, ListRootsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { OrderedStdioClientTransport } from './progress.mjs';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const spec = z.array(z.strictObject({
  name: z.string().regex(/^[a-z][a-z0-9]{0,19}$/),
  entry: z.string().min(1).max(4096),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  args: z.array(z.string().max(1024).refine(s => !s.includes('\0'))).max(16).default([]),
  tools: z.array(z.string().regex(/^[a-zA-Z0-9_.-]{1,80}$/)).max(32).default([]),
  sampling: samplingSpec.optional(),
  form: formSpec.optional(),
  root: z.strictObject({
    mount: z.string().regex(/^[a-z][a-z0-9_]{0,23}$/),
    path: z.string().min(1).max(4096)
  }).optional(),
  catalog: catalogSpec
})).min(1).max(4);

export async function loadRegistry(file, approval) {
  if (!path.isAbsolute(file) || !approval) throw Error('Absolute registry path and UAMB_REGISTRY_SHA256 required');
  const data = await fs.readFile(file);
  if (data.length > 65536 || digest(data) !== approval) throw Error('Registry approval mismatch');
  const entries = spec.parse(JSON.parse(data));
  const seen = new Set();
  for (const item of entries) {
    if (seen.has(item.name) || new Set(item.tools).size !== item.tools.length ||
        !path.isAbsolute(item.entry)) throw Error('Invalid registry entry');
    if (!item.tools.length && !item.catalog.length) throw Error('Empty registry grant');
    if (item.sampling && (item.form || item.tools.length !== 1 || item.catalog.length)) {
      throw Error('A sampling peer requires one tool without forms or catalogs');
    }
    if (item.form && (item.tools.length !== 1 || item.catalog.length)) {
      throw Error('A form peer requires one tool and no catalog');
    }
    validateCatalog(item);
    seen.add(item.name);
    item.entry = await fs.realpath(item.entry);
    const dir = path.dirname(item.entry);
    if (dir === path.parse(dir).root || dir.includes('*') || !/\.[cm]?js$/.test(item.entry)) {
      throw Error('Use a dedicated Node package directory');
    }
    await verify(item);
  }
  return entries;
}

export function validateRootBindings(registry, mounts) {
  for (const { root, entry, catalog } of registry) {
    if (!mounts && !root) continue;
    if (!mounts || !root || catalog.length || mounts.get(root.mount) !== root.path ||
        /[*,]/.test(root.path)) throw Error('Expected one pinned tool-only mount in client Roots mode');
    // Package read access must not include any other mounted project.
    const dir = path.dirname(entry);
    for (const base of mounts.values()) {
      if (overlap(dir, base) || (base !== root.path && overlap(root.path, base))) {
        throw Error('Use separate non-overlapping package and project directories');
      }
    }
  }
}

function overlap(a, b) {
  function inside(parent, target) {
    const rel = path.relative(parent, target);
    return !path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep);
  }
  return inside(a, b) || inside(b, a);
}

async function verify(item) {
  if (await fs.realpath(item.entry) !== item.entry ||
      digest(await fs.readFile(item.entry)) !== item.sha256) throw Error('Unapproved server entry');
}

// Each protocol session owns its child processes. Never retry an interrupted tool call.
export class Plugin {
  #pending;
  #client;
  #closed = false;
  #closing;

  constructor(item, info, notify, permit, relay) {
    this.relay = relay;
    this.permit = permit;
    this.directory = new ToolDirectory(item.tools, notify);
    this.item = item;
    this.info = info;
  }

  async #start() {
    const { entry, args, root } = this.item;
    await verify(this.item);
    if (this.#closed) throw Error('Session closed');
    if (root && (await fs.realpath(root.path) !== root.path || !this.permit?.(root.mount) || this.#closed)) {
      throw Error('Root unavailable');
    }
    const capabilities = {};
    if (root) capabilities.roots = {};
    if (this.relay && this.item.form) capabilities.elicitation = { form: {} };
    if (this.relay && this.item.sampling) capabilities.sampling = {};
    const client = new Client(this.info, { capabilities });
    if (this.relay) client.setRequestHandler(this.item.sampling ? CreateMessageRequestSchema : ElicitRequestSchema, this.relay.handle);
    if (root) {
      client.setRequestHandler(ListRootsRequestSchema, () => ({
        roots: !this.#closed && this.permit(root.mount) ? [{ uri: pathToFileURL(root.path).href }] : []
      }));
    }
    this.#client = client;
    const dir = path.dirname(entry);
    client.onclose = () => {
      this.directory.detach(client, this.#closed);
      if (this.#client === client) {
        this.#pending = undefined;
        if (!this.#closed) this.onDisconnect?.(client);
      }
    };
    try {
      const options = { timeout: 8000 };
      await client.connect(new OrderedStdioClientTransport({
        command: process.execPath, cwd: dir, stderr: 'ignore',
        args: ['--permission', '--allow-fs-read=' + dir,
          ...(root ? ['--allow-fs-read=' + root.path] : []), '--', entry, ...args]
      }), options);
      await this.directory.attach(client);
      const state = { client, catalog: await discover(client, this.item) };
      if (this.#closed || this.#client !== client) throw Error('Session closed');
      await this.onReconnect?.(state);
      return state;
    } catch (error) {
      await client.close();
      throw error;
    }
  }

  ready() {
    if (this.#closed) throw Error('Session closed');
    return this.#pending ??= this.#start().catch(error => {
      this.#pending = undefined;
      throw error;
    });
  }

  async close() {
    if (this.#closed) return this.#closing;
    this.#closed = true;
    this.relay?.close();
    this.onShutdown?.();
    return this.#closing = this.#client?.close();
  }
}
