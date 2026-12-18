export type ProviderInputItem =
  | { type: "message"; role: "developer" | "user" | "assistant"; content: string }
  | { type: "function_call"; call_id: string; name: string; arguments: string; namespace?: string }
  | { type: "function_call_output"; call_id: string; output: string };

export interface ProviderToolDefinition {
  name: string;
  description?: string;
  parameters: Record<string, unknown>;
}

export interface ProviderCapabilities {
  streaming: boolean;
  structuredToolCalling: boolean;
  toolSchemaMode: "none" | "additional_tools" | "tools" | "mock";
  cancellation: boolean;
  usageReporting: boolean;
  contextWindow?: number;
  reasoningEfforts?: Array<"low" | "medium" | "high" | "xhigh" | "max">;
  defaultReasoningEffort?: "low" | "medium" | "high" | "xhigh" | "max";
}

export interface ProviderRequest {
  model: string;
  input: ProviderInputItem[];
  tools: ProviderToolDefinition[];
  reasoningEffort?: "low" | "medium" | "high" | "xhigh" | "max";
  signal?: AbortSignal;
}

export type ProviderEvent =
  | { type: "text_delta"; delta: string }
  | { type: "tool_call"; callId: string; name: string; argumentsJson: string; namespace?: string }
  | { type: "usage"; inputTokens?: number; outputTokens?: number }
  | { type: "response_completed" }
  | { type: "provider_error"; code: string; message: string };

export interface ProviderModel {
  id: string;
  displayName: string;
  contextWindow?: number;
  capabilities: ProviderCapabilities;
}

export interface ProviderAdapter {
  readonly id: string;
  listModels(): Promise<ProviderModel[]>;
  capabilitiesFor(modelId: string): ProviderCapabilities;
  stream(request: ProviderRequest): AsyncIterable<ProviderEvent>;
}

export interface McpToolDescriptor {
  serverId: string;
  serverTrust: "untrusted" | "trusted";
  name: string;
  description?: string;
  inputSchema: Record<string, unknown>;
  annotations?: {
    readOnlyHint?: boolean;
    destructiveHint?: boolean;
    idempotentHint?: boolean;
    openWorldHint?: boolean;
  };
}

export interface McpCallResult {
  content: unknown[];
  structuredContent?: unknown;
  isError?: boolean;
}
