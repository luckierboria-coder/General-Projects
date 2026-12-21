import { z } from 'zod';
import { isDeepStrictEqual } from 'node:util';
import { ElicitResultSchema } from '@modelcontextprotocol/sdk/types.js';
import { getSupportedElicitationModes } from '@modelcontextprotocol/sdk/client/index.js';

const label = z.string().trim().min(1).max(100);
const field = z.union([
  z.strictObject({ type: z.literal('boolean'), title: label.optional() }),
  z.strictObject({ type: z.literal('string'), title: label.optional(),
    enum: z.array(label).min(2).max(12).refine(a => new Set(a).size === a.length) })
]);
const key = z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,39}$/).refine(k => !(k in Object.prototype));
export const formSpec = z.strictObject({
  message: z.string().trim().min(1).max(500),
  requestedSchema: z.strictObject({
    type: z.literal('object'),
    properties: z.record(key, field),
    required: z.array(key).min(1).max(8)
  }).refine(({ properties, required }) => required.length === Object.keys(properties).length &&
    new Set(required).size === required.length && required.every(k => Object.hasOwn(properties, k)))
});

export function supportsForm(server) {
  return getSupportedElicitationModes(server.getClientCapabilities()?.elicitation).supportsFormMode;
}

// One dedicated worker and one form per originating tools/call. Never trust
// a peer-supplied label, schema, URL or metadata as the client-facing prompt.
export function formRelay(item, extra, permit) {
  let state = 'starting';
  const controller = new AbortController();
  const { message, requestedSchema } = item.form;
  const allowed = () => !controller.signal.aborted && !extra.signal.aborted &&
    (!item.root || permit(item.root.mount));
  return {
    start() { state = 'ready'; },
    accepted() { return state === 'accepted' && allowed(); },
    close() {
      if (state === 'waiting') controller.abort();
      state = 'closed';
    },
    async handle({ params }, downstream) {
      if (state !== 'ready' || !allowed()) return { action: 'cancel' };
      state = 'waiting';
      if (params.mode === 'url' || params.message !== message ||
          !isDeepStrictEqual(params.requestedSchema, requestedSchema)) return { action: 'cancel' };
      const signal = AbortSignal.any([controller.signal, extra.signal, downstream.signal]);
      try {
        const answer = await extra.sendRequest({
          method: 'elicitation/create',
          params: { mode: 'form', message: '[' + item.name + '/' + item.tools[0] + '] ' + message, requestedSchema }
        }, ElicitResultSchema, { signal, timeout: 45000 });
        state = 'answered';
        if (!allowed() || signal.aborted) return { action: 'cancel' };
        if (answer.action !== 'accept') return { action: answer.action };
        const { content } = answer;
        if (!content || Object.keys(content).length !== requestedSchema.required.length) return { action: 'cancel' };
        for (const name of requestedSchema.required) {
          const spec = requestedSchema.properties[name];
          if (!Object.hasOwn(content, name) || (spec.type === 'boolean'
            ? typeof content[name] !== 'boolean' : !spec.enum.includes(content[name]))) return { action: 'cancel' };
        }
        state = 'accepted';
        return { action: 'accept', content };
      } catch { return { action: 'cancel' }; }
    }
  };
}
