import { z } from 'zod';
import { CreateMessageResultSchema, McpError, ErrorCode } from '@modelcontextprotocol/sdk/types.js';

export const samplingSpec = z.strictObject({
  input: z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,39}$/).refine(key => !(key in Object.prototype)),
  maxTokens: z.number().int().min(1).max(2048)
});

const textRequest = z.strictObject({
  messages: z.tuple([z.strictObject({
    role: z.literal('user'),
    content: z.strictObject({ type: z.literal('text'), text: z.string().min(1).max(8192) })
  })]),
  includeContext: z.literal('none').optional(),
  maxTokens: z.number().int().positive(),
  _meta: z.unknown().optional()
});

function deny() {
  throw new McpError(ErrorCode.InvalidRequest, 'Sampling unavailable or denied');
}

// A fresh worker gets at most one attempt, tied to the calling session and the
// approved input argument. Neither peer metadata nor client errors cross it.
export function samplingRelay(item, extra, permit) {
  let state = 'starting';
  let input;
  const controller = new AbortController();
  const allowed = () => !controller.signal.aborted && !extra.signal.aborted &&
    (!item.root || permit(item.root.mount));
  return {
    start(args) {
      const key = item.sampling.input;
      if (!Object.hasOwn(args, key) || typeof args[key] !== 'string' ||
          !args[key].length || args[key].length > 8192) deny();
      input = args[key];
      state = 'ready';
    },
    accepted() { return state === 'accepted' && allowed(); },
    close() {
      if (state === 'waiting') controller.abort();
      state = 'closed';
    },
    async handle({ params }, downstream) {
      if (state !== 'ready' || !allowed()) deny();
      state = 'used';
      const request = textRequest.safeParse(params);
      if (!request.success || request.data.messages[0].content.text !== input ||
          request.data.maxTokens > item.sampling.maxTokens) deny();
      const signal = AbortSignal.any([controller.signal, extra.signal, downstream.signal]);
      if (signal.aborted) deny();
      state = 'waiting';
      try {
        const result = await extra.sendRequest({
          method: 'sampling/createMessage',
          params: {
            messages: [{ role: 'user', content: { type: 'text', text: input } }],
            includeContext: 'none', maxTokens: request.data.maxTokens
          }
        }, CreateMessageResultSchema, { signal, timeout: 45000 });
        if (!allowed() || signal.aborted || result.role !== 'assistant' ||
            result.content.type !== 'text' || result.content.text.length > 32768 ||
            result.model.length > 256) deny();
        const { model, stopReason } = result;
        state = 'accepted';
        return {
          role: 'assistant', model, content: { type: 'text', text: result.content.text },
          ...(['endTurn', 'maxTokens', 'stopSequence'].includes(stopReason) && { stopReason })
        };
      } catch {
        state = 'denied';
        return deny();
      }
    }
  };
}
