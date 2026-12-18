import OpenAI from "openai";
import type { ProviderAdapter, ProviderCapabilities, ProviderEvent, ProviderInputItem, ProviderModel, ProviderRequest, ProviderToolDefinition } from "@pic2/core";

export interface TokenSource {
  getAccessToken(): Promise<string>;
}

export interface ModelCapability {
  structuredToolCalling: boolean;
  contextWindow?: number;
  reasoningEfforts?: Array<"low" | "medium" | "high" | "xhigh" | "max">;
  defaultReasoningEffort?: "low" | "medium" | "high" | "xhigh" | "max";
}

const GPT_62_SOL_CAPABILITY: ModelCapability = {
  structuredToolCalling: true,
  contextWindow: 1_050_000,
  reasoningEfforts: ["low", "medium", "high", "xhigh", "max"],
  defaultReasoningEffort: "low"
};

function resolveCapability(
  modelId: string,
  resolver: ModelCapabilityResolver
): ModelCapability | undefined {
  return resolver(modelId) ?? (modelId === "gpt-6.2-sol" ? GPT_62_SOL_CAPABILITY : undefined);
}

export interface SiwcModelCatalogEntry {
  slug: string;
  display_name: string;
  visibility: string;
}

export function parseSiwcModelCatalog(payload: unknown): ProviderModel[] {
  if (!payload || typeof payload !== "object" || !Array.isArray((payload as { models?: unknown }).models)) {
    throw new Error("SIWC model catalog response has an invalid shape");
  }
  return ((payload as { models: unknown[] }).models)
    .filter((item): item is SiwcModelCatalogEntry =>
      !!item && typeof item === "object" &&
      typeof (item as SiwcModelCatalogEntry).slug === "string" &&
      typeof (item as SiwcModelCatalogEntry).display_name === "string" &&
      (item as SiwcModelCatalogEntry).visibility === "list")
    .map(item => {
      const capability = item.slug === "gpt-6.2-sol" ? GPT_62_SOL_CAPABILITY : undefined;
      return {
        id: item.slug,
        displayName: item.display_name,
        ...(capability?.contextWindow ? { contextWindow: capability.contextWindow } : {}),
        capabilities: {
          streaming: true,
          structuredToolCalling: capability?.structuredToolCalling ?? false,
          toolSchemaMode: "additional_tools" as const,
          cancellation: true,
          usageReporting: true,
          ...(capability?.contextWindow ? { contextWindow: capability.contextWindow } : {}),
          ...(capability?.reasoningEfforts ? { reasoningEfforts: capability.reasoningEfforts } : {}),
          ...(capability?.defaultReasoningEffort ? { defaultReasoningEffort: capability.defaultReasoningEffort } : {})
        }
      };
    });
}

export type ModelCapabilityResolver = (modelId: string) => ModelCapability | undefined;

export function reasoningRequestOptions(
  modelId: string,
  requested: "low" | "medium" | "high" | "xhigh" | "max" | undefined,
  resolver: ModelCapabilityResolver
): { reasoning?: { effort: "low" | "medium" | "high" | "xhigh" | "max" } } {
  const effort = requested ?? resolveCapability(modelId, resolver)?.defaultReasoningEffort;
  return effort ? { reasoning: { effort } } : {};
}

function toSdkInput(input: ProviderInputItem[]): OpenAI.Responses.ResponseInputItem[] {
  return input.map(item => {
    if (item.type === "message") {
      return { role: item.role, content: item.content } as OpenAI.Responses.ResponseInputItem;
    }
    if (item.type === "function_call") {
      return {
        type: "function_call",
        call_id: item.call_id,
        name: item.name,
        arguments: item.arguments,
        ...(item.namespace ? { namespace: item.namespace } : {})
      } as OpenAI.Responses.ResponseInputItem;
    }
    return {
      type: "function_call_output",
      call_id: item.call_id,
      output: item.output
    } as OpenAI.Responses.ResponseInputItem;
  });
}

function functionTools(tools: ProviderToolDefinition[]): OpenAI.Responses.ReplayTool[] {
  return tools.map(tool => ({
    type: "function",
    name: tool.name,
    ...(tool.description ? { description: tool.description } : {}),
    parameters: tool.parameters,
    strict: false
  })) as OpenAI.Responses.ReplayTool[];
}

export function buildSiwcInput(
  input: ProviderInputItem[],
  tools: ProviderToolDefinition[]
): OpenAI.Responses.ResponseInputItem[] {
  const mapped = toSdkInput(input);
  if (tools.length === 0) return mapped;
  const additionalTools: OpenAI.Responses.ResponseInputItem.AdditionalTools = {
    type: "additional_tools",
    role: "developer",
    tools: functionTools(tools)
  };
  return [additionalTools, ...mapped];
}

export function buildApiInput(input: ProviderInputItem[]): OpenAI.Responses.ResponseInputItem[] {
  return toSdkInput(input);
}

abstract class ResponsesProviderBase implements ProviderAdapter {
  abstract readonly id: string;
  protected abstract readonly mode: "siwc" | "api";
  protected abstract createClient(): Promise<OpenAI>;

  constructor(private readonly resolveModel: ModelCapabilityResolver) {}

  async listModels(): Promise<ProviderModel[]> {
    const client = await this.createClient();
    const page = await client.models.list();
    return page.data.map(model => {
      const capabilities = this.capabilitiesFor(model.id);
      return {
        id: model.id,
        displayName: model.id,
        ...(capabilities.contextWindow !== undefined ? { contextWindow: capabilities.contextWindow } : {}),
        capabilities
      };
    });
  }

  capabilitiesFor(modelId: string): ProviderCapabilities {
    const model = resolveCapability(modelId, this.resolveModel);
    return {
      streaming: true,
      structuredToolCalling: model?.structuredToolCalling ?? false,
      toolSchemaMode: this.mode === "siwc" ? "additional_tools" : "tools",
      cancellation: true,
      usageReporting: true,
      ...(model?.contextWindow ? { contextWindow: model.contextWindow } : {}),
      ...(model?.reasoningEfforts ? { reasoningEfforts: model.reasoningEfforts } : {}),
      ...(model?.defaultReasoningEffort ? { defaultReasoningEffort: model.defaultReasoningEffort } : {})
    };
  }

  async *stream(request: ProviderRequest): AsyncIterable<ProviderEvent> {
    const capabilities = this.capabilitiesFor(request.model);
    if (request.tools.length > 0 && !capabilities.structuredToolCalling) {
      throw new Error(`Model ${request.model} is not verified for structured tool calling`);
    }

    const input = this.mode === "siwc"
      ? buildSiwcInput(request.input, request.tools)
      : buildApiInput(request.input);

    const params = {
      model: request.model,
      input,
      store: false,
      stream: true,
      ...reasoningRequestOptions(request.model, request.reasoningEffort, this.resolveModel),
      ...(this.mode === "api" && request.tools.length > 0 ? { tools: functionTools(request.tools) } : {})
    } as OpenAI.Responses.ResponseCreateParamsStreaming;

    const client = await this.createClient();
    const stream = await client.responses.create(params, { signal: request.signal });
    const emittedCallIds = new Set<string>();

    for await (const rawEvent of stream) {
      const event = rawEvent as unknown as {
        type: string;
        delta?: string;
        item?: { type?: string; call_id?: string; name?: string; arguments?: string; namespace?: string };
        response?: {
          output?: Array<{ type?: string; call_id?: string; name?: string; arguments?: string; namespace?: string }>;
          usage?: { input_tokens?: number; output_tokens?: number };
          output_text?: string;
          error?: { message?: string; code?: string };
        };
        message?: string;
      };

      if (event.type === "response.output_text.delta" && event.delta) {
        yield { type: "text_delta", delta: event.delta };
      } else if (event.type === "response.output_item.done" && event.item?.type === "function_call") {
        const item = event.item;
        if (item.call_id && item.name && !emittedCallIds.has(item.call_id)) {
          emittedCallIds.add(item.call_id);
          yield {
            type: "tool_call",
            callId: item.call_id,
            name: item.name,
            argumentsJson: item.arguments ?? "{}",
            ...(item.namespace ? { namespace: item.namespace } : {})
          };
        }
      } else if (event.type === "response.completed") {
        for (const item of event.response?.output ?? []) {
          if (item.type === "function_call" && item.call_id && item.name && !emittedCallIds.has(item.call_id)) {
            emittedCallIds.add(item.call_id);
            yield {
              type: "tool_call",
              callId: item.call_id,
              name: item.name,
              argumentsJson: item.arguments ?? "{}",
              ...(item.namespace ? { namespace: item.namespace } : {})
            };
          }
        }
        const usage = event.response?.usage;
        if (usage) {
          yield {
            type: "usage",
            ...(usage.input_tokens !== undefined ? { inputTokens: usage.input_tokens } : {}),
            ...(usage.output_tokens !== undefined ? { outputTokens: usage.output_tokens } : {})
          };
        }
        yield { type: "response_completed" };
      } else if (event.type === "response.failed" || event.type === "error") {
        yield {
          type: "provider_error",
          code: event.response?.error?.code ?? event.type,
          message: event.response?.error?.message ?? event.message ?? "Provider request failed"
        };
      } else if (event.type === "response.incomplete") {
        yield {
          type: "provider_error",
          code: "response_incomplete",
          message: "Provider response was incomplete"
        };
      }
    }
  }
}

export class SIWCResponsesProvider extends ResponsesProviderBase {
  readonly id = "siwc-direct";
  protected readonly mode = "siwc" as const;

  constructor(
    private readonly tokenSource: TokenSource,
    resolveModel: ModelCapabilityResolver,
    private readonly fetchImpl: typeof fetch = fetch
  ) {
    super(resolveModel);
  }

  override async listModels(): Promise<ProviderModel[]> {
    const token = await this.tokenSource.getAccessToken();
    if (!token) throw new Error("SIWC access token is unavailable");
    const response = await this.fetchImpl("https://api.openai.com/v1/models", {
      method: "GET",
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }
    });
    if (!response.ok) throw new Error(`SIWC model catalog request failed: HTTP ${response.status}`);
    return parseSiwcModelCatalog(await response.json()).map(model => ({
      ...model,
      capabilities: this.capabilitiesFor(model.id),
      ...(this.capabilitiesFor(model.id).contextWindow !== undefined
        ? { contextWindow: this.capabilitiesFor(model.id).contextWindow }
        : {})
    }));
  }

  protected async createClient(): Promise<OpenAI> {
    const token = await this.tokenSource.getAccessToken();
    if (!token) throw new Error("SIWC access token is unavailable");
    return new OpenAI({
      apiKey: token,
      baseURL: "https://api.openai.com/v1",
      maxRetries: 0
    });
  }
}

export class OpenAIAPIResponsesProvider extends ResponsesProviderBase {
  readonly id = "openai-api";
  protected readonly mode = "api" as const;

  constructor(
    private readonly apiKey: string,
    resolveModel: ModelCapabilityResolver
  ) {
    super(resolveModel);
  }

  protected async createClient(): Promise<OpenAI> {
    if (!this.apiKey) throw new Error("OpenAI API key is unavailable");
    return new OpenAI({ apiKey: this.apiKey, maxRetries: 0 });
  }
}
