import { catalogSpec, discover, validateCatalog } from './catalog.mjs';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const spec = z.array(z.strictObject({
  name: z.string().regex(/^[a-z][a-z0-9]{0,19}$/),
  entry: z.string().min(1).max(4096),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  args: z.array(z.string().max(1024).refine(s => !s.includes('\0'))).max(16).default([]),
  tools: z.array(z.string().regex(/^[a-zA-Z0-9_.-]{1,80}$/)).max(32).default([]),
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

async function verify(item) {
  if (await fs.realpath(item.entry) !== item.entry ||
      digest(await fs.readFile(item.entry)) !== item.sha256) throw Error('Unapproved server entry');
}

// Each protocol session owns its child processes. Never retry an interrupted tool call.
export class Plugin {
  #pending;
  #client;
  #closed = false;

  constructor(item, info) {
    this.item = item;
    this.info = info;
  }

  async #start() {
    const { entry, args, tools } = this.item;
    await verify(this.item);
    if (this.#closed) throw Error('Session closed');
    const client = new Client(this.info);
    this.#client = client;
    const dir = path.dirname(entry);
    client.onclose = () => {
      if (this.#client === client) {
        this.#pending = undefined;
        if (!this.#closed) this.onDisconnect?.(client);
      }
    };
    try {
      const options = { timeout: 8000 };
      await client.connect(new StdioClientTransport({
        command: process.execPath, cwd: dir, stderr: 'ignore',
        args: ['--permission', '--allow-fs-read=' + dir, '--', entry, ...args]
      }), options);
      if (tools.length && !client.getServerCapabilities()?.tools) throw Error('No tools');
      const available = new Map();
      let cursor;
      for (let page = 0; tools.length && page < 8; page++) {
        const result = await client.listTools({ cursor }, options);
        for (const tool of result.tools) {
          if (tools.includes(tool.name)) available.set(tool.name, tool.inputSchema);
        }
        cursor = result.nextCursor;
        if (!cursor || available.size === tools.length) break;
      }
      if (available.size !== tools.length) throw Error('Required tool missing');
      const validators = new Map();
      for (const [name, schema] of available) {
        validators.set(name, new AjvJsonSchemaValidator().getValidator(schema));
      }
      const state = { client, available, validators, catalog: await discover(client, this.item) };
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
    this.#closed = true;
    this.onShutdown?.();
    await this.#client?.close();
  }
}
