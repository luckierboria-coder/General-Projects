import http from 'node:http';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { once } from 'node:events';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';

export function credentials(value) {
  const keys = value?.split(',') || [];
  if (!keys.length || keys.length > 16 || new Set(keys).size !== keys.length ||
      keys.some(key => !/^[a-f0-9]{64}$/.test(key))) {
    throw Error('UAMB_TOKENS requires 1–16 distinct 32-byte lowercase hex secrets');
  }
  return keys.map(key => Buffer.from('Bearer ' + key));
}

export async function listen(port, keys, createServer) {
  const sessions = new Map();
  const ttl = 15 * 60 * 1000;
  let stopping = false;
  function release(entry) {
    if (!sessions.delete(entry.id)) return;
    clearTimeout(entry.timer);
    return entry.server.close();
  }
  function refresh(entry) {
    clearTimeout(entry.timer);
    entry.timer = setTimeout(() => release(entry), ttl);
    entry.timer.unref();
  }
  async function route(req, res) {
    const fail = status => res.writeHead(status).end();
    res.setHeader('Cache-Control', 'no-store');
    const host = '127.0.0.1:' + listener.address()?.port;
    if (stopping) return fail(503);
    if (req.headers.host !== host || (req.headers.origin !== undefined &&
        req.headers.origin !== 'http://' + host)) return fail(403);
    const auth = Buffer.from(req.headers.authorization || '');
    const owner = keys.findIndex(key => key.length === auth.length && timingSafeEqual(key, auth));
    if (owner < 0) {
      res.setHeader('WWW-Authenticate', 'Bearer realm="UAMB"');
      return fail(401);
    }
    const legacy = req.url === '/sse';
    const message = /^\/messages\?sessionId=([a-f0-9-]+)$/.exec(req.url);
    if (!legacy && !message && req.url !== '/mcp') return fail(404);
    const methods = legacy ? ['GET'] : message ? ['POST'] : ['GET', 'POST', 'DELETE'];
    if (!methods.includes(req.method)) return fail(405);
    let body;
    if (req.method === 'POST') {
      if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') return fail(415);
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        if ((size += chunk.length) > 262144) return fail(413);
        chunks.push(chunk);
      }
      try { body = JSON.parse(Buffer.concat(chunks).toString()); }
      catch { return fail(400); }
      if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(400);
    }
    if (stopping) return fail(503);
    const id = message?.[1] ?? req.headers['mcp-session-id'];
    if (id !== undefined) {
      const entry = sessions.get(id);
      if (!entry || entry.owner !== owner || entry.legacy !== Boolean(message)) return fail(404);
      refresh(entry);
      return message ? entry.transport.handlePostMessage(req, res, body)
        : entry.transport.handleRequest(req, res, body);
    }
    if (!legacy && (!body || !isInitializeRequest(body))) return fail(400);
    if (sessions.size >= 32 || [...sessions.values()].filter(s => s.owner === owner).length >= 8) return fail(429);
    const uuid = randomUUID();
    const transport = legacy ? new SSEServerTransport('/messages', res)
      : new StreamableHTTPServerTransport({ sessionIdGenerator: () => uuid });
    const server = createServer(owner);
    const entry = { id: legacy ? transport.sessionId : uuid, owner, legacy, server, transport };
    sessions.set(entry.id, entry);
    const stopPlugins = server.server.onclose;
    server.server.onclose = () => {
      stopPlugins?.();
      sessions.delete(entry.id);
      clearTimeout(entry.timer);
    };
    refresh(entry);
    try {
      await server.connect(transport);
      if (!legacy) {
        await transport.handleRequest(req, res, body);
        if (!transport.sessionId || res.statusCode >= 400) await release(entry);
      }
    } catch (error) {
      await release(entry);
      throw error;
    }
  }
  const listener = http.createServer({ requestTimeout: 15000, headersTimeout: 10000 }, (req, res) => {
    route(req, res).catch(() => {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  });
  listener.listen(port, '127.0.0.1');
  await once(listener, 'listening');
  return {
    port: listener.address().port,
    async close() {
      stopping = true;
      listener.close();
      await Promise.allSettled([...sessions.values()].map(release));
      listener.closeAllConnections();
    }
  };
}
