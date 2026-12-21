import { setTimeout as delay } from 'node:timers/promises';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { ErrorCode, McpError } from '@modelcontextprotocol/sdk/types.js';

// The SDK assigns a private downstream token per request. Only send the original
// client token back through the inbound request's own response stream.
export function progressScope() {
  const active = new Set();
  return handler => async (request, extra) => {
    const token = extra._meta?.progressToken;
    if (token === undefined) return handler(request, extra);
    if (active.has(token)) throw new McpError(ErrorCode.InvalidParams, 'Progress token already in use');
    active.add(token);
    const { signal } = extra;
    let accepting = true;
    let last = -Infinity;
    let sending;
    const queue = [];

    async function drain() {
      while (queue.length && !signal.aborted) {
        const params = queue.shift();
        try {
          await extra.sendNotification({ method: 'notifications/progress', params });
        } catch {
          accepting = false;
          queue.length = 0;
        }
      }
      sending = undefined;
    }

    function onprogress({ progress, total, message }) {
      if (!accepting || signal.aborted || !Number.isFinite(progress) || progress <= last) return;
      last = progress;
      const params = { progressToken: token, progress };
      if (Number.isFinite(total)) params.total = total;
      if (typeof message === 'string') params.message = message.slice(0, 4096);
      // Keep memory bounded when the receiver is slower than the sender.
      if (queue.length >= 64) queue.pop();
      queue.push(params);
      sending ??= drain();
    }

    try {
      return await handler(request, { ...extra, onprogress });
    } finally {
      accepting = false;
      await sending;
      // Give stock SDK receivers a separate read turn for the last update
      // before sending the final response. Transports may still buffer frames.
      if (!signal.aborted && last !== -Infinity) await delay(10);
      active.delete(token);
    }
  };
}

// SDK 1.32 dispatches notifications in a microtask but handles responses
// synchronously. Yield between frames so a response in the same pipe read
// cannot remove the handler for the preceding progress notification.
export class OrderedStdioClientTransport extends StdioClientTransport {
  async start() {
    const dispatch = this.onmessage;
    let pending = Promise.resolve();
    this.onmessage = (message, extra) => {
      pending = pending.then(() => dispatch(message, extra)).catch(error => this.onerror?.(error));
    };
    await super.start();
  }
}
