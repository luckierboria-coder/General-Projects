import { Client } from '@modelcontextprotocol/sdk/client/index.js';

// One connection per namespace. Reconnect on the next request, never replay a call.
export class ReadBackend {
  #pending;
  #closed = false;

  constructor(info, transport) {
    this.info = info;
    this.transport = transport;
  }

  connect() {
    if (this.#closed) throw Error('Backend closed');
    if (!this.#pending) {
      const client = new Client(this.info);
      const clear = () => {
        if (this.#pending === pending) this.#pending = undefined;
      };
      const pending = this.#open(client).catch(async error => {
        clear();
        await client.close();
        throw error;
      });
      this.#pending = pending;
      client.onclose = clear;
    }
    return this.#pending;
  }

  async #open(client) {
    const options = { timeout: 10000 };
    await client.connect(this.transport(), options);
    if (!client.getServerCapabilities()?.tools) throw Error('Backend lacks tools capability');
    let cursor;
    for (let page = 0; page < 16; page++) {
      const result = await client.listTools({ cursor }, options);
      if (result.tools.some(tool => tool.name === 'read_file')) return client;
      cursor = result.nextCursor;
      if (!cursor) break;
    }
    throw Error('Backend lacks read_file');
  }

  read(name, signal, onprogress) {
    return this.call('read_file', { path: name }, signal, onprogress);
  }

  async call(name, args, signal, onprogress) {
    if (!['read_file', 'list_files', 'search_files', 'file_info'].includes(name)) throw Error('Not a read tool');
    signal.throwIfAborted();
    const client = await this.connect();
    signal.throwIfAborted();
    return client.callTool({
      name, arguments: { ...args, root: 'project' }
    }, undefined, { signal, onprogress, timeout: 10000 });
  }

  async close() {
    this.#closed = true;
    const client = await this.#pending?.catch(() => undefined);
    await client?.close();
  }
}
