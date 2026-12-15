import { Tiktoken } from "js-tiktoken/lite";
import o200k from "js-tiktoken/ranks/o200k_base";
import cl100k from "js-tiktoken/ranks/cl100k_base";
import type { ChatInput } from "./provider-adapter.js";

const tokenizers = new Map<string,Tiktoken>();

export interface ModelBudget {
  window: number;
  output: number;
  encoding: "o200k" | "cl100k";
  estimated: boolean;
}

export function modelBudget(model: string): ModelBudget {
  // Only use documented context windows for stable model families.
  if (/^gpt-4\.1(?:-(?:mini|nano))?(?:-2025-04-14)?$/.test(model))
    return {window:1_047_576,output:8192,encoding:"o200k",estimated:false};
  if (/^gpt-4o(?:-mini)?(?:-20\d\d-\d\d-\d\d)?$/.test(model))
    return {window:128_000,output:4096,encoding:"o200k",estimated:false};
  if (/^gpt-5(?:-(?:mini|nano))?(?:-2025-08-07)?$/.test(model))
    return {window:400_000,output:8192,encoding:"o200k",estimated:false};
  if (/^gpt-4-turbo(?:-2024-04-09)?$/.test(model))
    return {window:128_000,output:4096,encoding:"cl100k",estimated:false};
  return {window:8192,output:2048,encoding:"o200k",estimated:true};
}

export class TokenBudget {
  readonly model: ModelBudget;
  readonly capacity: number;
  private readonly tokenizer: Tiktoken;
  constructor(model: ModelBudget) {
    this.model = model;
    // Allow space for provider framing and hidden fields.
    this.capacity = Math.min(64_000,Math.floor((model.window-model.output)*0.9));
    let tokenizer = tokenizers.get(model.encoding);
    if (!tokenizer) {
      tokenizer = new Tiktoken(model.encoding === "o200k" ? o200k : cl100k);
      tokenizers.set(model.encoding,tokenizer);
    }
    this.tokenizer = tokenizer;
  }
  count(text: string): number {
    let count = 0;
    const chunkSize = 8192;
    for (let offset = 0; offset < text.length; offset += chunkSize) {
      count += this.tokenizer.encode(text.slice(offset,offset+chunkSize),[],[]).length + (offset > 0 ? 1 : 0);
      if (count > this.capacity) return count;
    }
    return this.model.estimated ? Math.max(Math.ceil(count*1.3),Math.ceil(Buffer.byteLength(text)/2)) : count;
  }
  message(message: ChatInput): number {
    return this.count(message.content)+12;
  }
}
