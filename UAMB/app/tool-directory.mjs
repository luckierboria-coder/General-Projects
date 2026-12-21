import { isDeepStrictEqual } from 'node:util';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import { ToolListChangedNotificationSchema } from '@modelcontextprotocol/sdk/types.js';

// One directory per approved worker per session. A changed schema and its validator
// become visible together. A missing, ambiguous or invalid tool never retains an old grant.
async function scan(client, allowed, previous) {
  const schemas = new Map();
  const next = new Map();
  const signal = AbortSignal.timeout(8000);
  let cursor;
  for (let page = 0; page < 8; page++) {
    const result = await client.listTools({ cursor }, { signal, timeout: 8000 });
    for (const { name, inputSchema } of result.tools) {
      if (allowed.includes(name)) schemas.set(name, schemas.has(name) ? null : inputSchema);
    }
    cursor = result.nextCursor;
    if (cursor === undefined) break;
  }
  if (cursor !== undefined) throw Error('Tool discovery exceeded page limit');
  for (const name of allowed) {
    const schema = schemas.get(name);
    if (!schema || schema.$async) continue;
    const old = previous.get(name);
    if (old && isDeepStrictEqual(old.schema, schema)) {
      next.set(name, old);
      continue;
    }
    try {
      const validate = new AjvJsonSchemaValidator().getValidator(schema);
      next.set(name, { schema, validate });
    } catch {
      // Reject only the broken schema. Other approved tools remain usable.
    }
  }
  return next;
}

export class ToolDirectory {
  #entries = new Map();
  #connection;
  #published = false;

  constructor(allowed, notify) {
    this.allowed = allowed;
    this.notify = notify;
  }

  #commit(entries) {
    const changed = entries.size !== this.#entries.size ||
      [...entries].some(([name, value]) => value !== this.#entries.get(name));
    this.#entries = entries;
    if (this.#published && changed) Promise.resolve().then(this.notify).catch(() => {});
    this.#published = true;
  }

  async attach(client) {
    const connection = { client, dirty: false };
    this.#connection = connection;
    if (!this.allowed.length || !client.getServerCapabilities()?.tools) {
      this.#commit(new Map());
      return;
    }
    if (client.getServerCapabilities().tools.listChanged) {
      client.setNotificationHandler(ToolListChangedNotificationSchema, () => {
        if (this.#connection === connection) this.#refresh(connection);
      });
    }
    await this.#refresh(connection);
  }

  #refresh(connection) {
    connection.dirty = true;
    if (connection.pending) return connection.pending;
    connection.pending = (async () => {
      try {
        do {
          connection.dirty = false;
          let next;
          try {
            next = await scan(connection.client, this.allowed, this.#entries);
            connection.failed = false;
          } catch {
            // Fail closed. A future explicit tools/list can retry discovery without replaying a call.
            next = new Map();
            connection.failed = true;
          }
          if (connection !== this.#connection) return;
          // If another notification arrived mid-scan, discard this intermediate view.
          if (!connection.dirty) this.#commit(next);
        } while (connection.dirty);
      } finally {
        connection.pending = undefined;
      }
    })();
    return connection.pending;
  }

  detach(client, closing) {
    if (this.#connection?.client !== client) return;
    this.#connection = undefined;
    if (!closing) this.#commit(new Map());
  }

  async list(client) {
    const connection = this.#connection;
    if (connection?.client !== client) return [];
    if (connection.failed && !connection.pending) this.#refresh(connection);
    while (connection.pending) await connection.pending;
    if (connection !== this.#connection) return [];
    return Array.from(this.#entries, ([name, entry]) => [name, entry.schema]);
  }

  async call(client, name, args, signal, report, timeout = 15000) {
    const connection = this.#connection;
    if (connection?.client !== client) throw Error('Disconnected worker');
    while (connection.pending) await connection.pending;
    const entry = this.#entries.get(name);
    if (connection !== this.#connection || !entry?.validate(args).valid) throw Error('Invalid tool request');
    signal.throwIfAborted();
    const onprogress = report && (event => {
      if (connection === this.#connection && !connection.pending && entry === this.#entries.get(name)) report(event);
    });
    const result = await client.callTool({ name, arguments: args }, undefined, { signal, onprogress, timeout });
    while (connection.pending) await connection.pending;
    if (connection !== this.#connection || entry !== this.#entries.get(name)) throw Error('Tool changed');
    return result;
  }
}
