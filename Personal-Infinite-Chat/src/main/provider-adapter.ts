import type { ModelChoice, Result } from "../shared/api.js";

export interface ChatInput {
  role: "user" | "assistant" | "developer";
  content: string;
}

export interface ProviderRequest {
  accountId: string;
  model: string;
  input: ChatInput[];
  instructions: string;
  maxOutputTokens: number;
  signal: AbortSignal;
  onDelta(delta: string): void;
}

export interface ProviderResponse {
  text: string;
  responseId?: string;
  usage?: { inputTokens: number; outputTokens: number };
}

export interface ProviderAdapter {
  chatModels(accountId: string, signal: AbortSignal): Promise<Result<ModelChoice[]>>;
  streamChat(request: ProviderRequest): Promise<Result<ProviderResponse>>;
}
