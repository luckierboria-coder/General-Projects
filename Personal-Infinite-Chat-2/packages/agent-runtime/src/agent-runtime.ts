import { Ajv } from "ajv";
import { Ajv2020 } from "ajv/dist/2020.js";
import type { McpCallResult, McpToolDescriptor, ProviderAdapter, ProviderInputItem, ProviderToolDefinition } from "@pic2/core";
import type { McpHost } from "@pic2/mcp-host";
import type { ApprovalHandler, PermissionPolicy } from "@pic2/permissions";

export interface AgentRunRequest {
  conversationId: string;
  model: string;
  reasoningEffort?: "low" | "medium" | "high" | "xhigh" | "max";
  userMessage: string;
  history?: ProviderInputItem[];
  provider: ProviderAdapter;
  mcpHost: McpHost;
  permissionPolicy: PermissionPolicy;
  approvalHandler?: ApprovalHandler;
  signal?: AbortSignal;
  maxIterations?: number;
  maxToolCalls?: number;
  onEvent?: (event: AgentRuntimeEvent) => void;
}

export interface AgentToolCallRecord {
  callId: string;
  providerName: string;
  serverId?: string;
  toolName?: string;
  status: "completed" | "denied" | "invalid" | "failed";
  result?: McpCallResult;
  error?: string;
}

export type AgentRuntimeEvent =
  | { type: "text_delta"; delta: string }
  | { type: "tool_call_started"; callId: string; serverId?: string; toolName?: string }
  | { type: "approval_required"; callId: string; serverId: string; toolName: string }
  | { type: "tool_call_completed"; callId: string; status: AgentToolCallRecord["status"] }
  | { type: "turn_completed"; text: string };

export interface AgentRunResult {
  text: string;
  toolCalls: AgentToolCallRecord[];
  input: ProviderInputItem[];
}

interface ToolBinding {
  providerTool: ProviderToolDefinition;
  serverId: string;
  toolName: string;
  descriptor: McpToolDescriptor;
}

function providerToolName(serverId: string, toolName: string): string {
  const normalized = `mcp_${serverId}_${toolName}`.replace(/[^a-zA-Z0-9_-]/g, "_");
  return normalized.slice(0, 120);
}

function serializeResult(result: McpCallResult): string {
  return JSON.stringify({ untrusted: true, result });
}

async function awaitWithAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) throw signal.reason ?? new Error("Agent turn cancelled");
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason ?? new Error("Agent turn cancelled"));
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}

function assertSafeSchema(schema: Record<string, unknown>): void {
  const serialized = JSON.stringify(schema);
  if (serialized.length > 65_536) throw new Error("MCP tool schema exceeds the 64 KiB limit");

  let visited = 0;
  const visit = (value: unknown, depth: number): void => {
    if (depth > 32) throw new Error("MCP tool schema exceeds the maximum nesting depth");
    visited += 1;
    if (visited > 10_000) throw new Error("MCP tool schema exceeds the maximum node count");
    if (Array.isArray(value)) {
      for (const item of value) visit(item, depth + 1);
    } else if (typeof value === "object" && value !== null) {
      const object = value as Record<string, unknown>;
      if (typeof object.$ref === "string" && !object.$ref.startsWith("#")) {
        throw new Error("External JSON Schema references are not allowed");
      }
      for (const child of Object.values(object)) visit(child, depth + 1);
    }
  };
  visit(schema, 0);
}

export class AgentRuntime {
  private readonly ajvDraft7 = new Ajv({ allErrors: true, strict: false });
  private readonly ajv2020 = new Ajv2020({ allErrors: true, strict: false });

  private validateArguments(schema: Record<string, unknown>, args: Record<string, unknown>): string | undefined {
    try {
      assertSafeSchema(schema);
      const declaredDraft = typeof schema.$schema === "string" ? schema.$schema : "";
      const validator = declaredDraft.includes("draft-07") ? this.ajvDraft7 : this.ajv2020;
      const validate = validator.compile(schema);
      return validate(args) ? undefined : validator.errorsText(validate.errors);
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  }

  async run(request: AgentRunRequest): Promise<AgentRunResult> {
    const capabilities = request.provider.capabilitiesFor(request.model);
    const catalog = capabilities.structuredToolCalling ? request.mcpHost.getToolCatalog() : [];
    const bindings = new Map<string, ToolBinding>();
    const tools = catalog.map(descriptor => {
      const name = providerToolName(descriptor.serverId, descriptor.name);
      if (bindings.has(name)) {
        throw new Error(`MCP provider tool-name collision: ${name}. Refusing ambiguous tool routing.`);
      }
      const providerTool: ProviderToolDefinition = {
        name,
        ...(descriptor.description ? { description: descriptor.description } : {}),
        parameters: descriptor.inputSchema
      };
      bindings.set(name, { providerTool, serverId: descriptor.serverId, toolName: descriptor.name, descriptor });
      return providerTool;
    });

    const input: ProviderInputItem[] = [
      ...(request.history ?? []),
      { type: "message", role: "user", content: request.userMessage }
    ];
    const toolCalls: AgentToolCallRecord[] = [];
    const maxIterations = request.maxIterations ?? 8;
    const maxToolCalls = request.maxToolCalls ?? 16;

    for (let iteration = 0; iteration < maxIterations; iteration += 1) {
      if (request.signal?.aborted) throw request.signal.reason ?? new Error("Agent turn cancelled");

      let responseText = "";
      const pendingCalls: Array<{ callId: string; name: string; argumentsJson: string; namespace?: string }> = [];

      for await (const event of request.provider.stream({
        model: request.model,
        input,
        tools,
        ...(request.reasoningEffort ? { reasoningEffort: request.reasoningEffort } : {}),
        signal: request.signal
      })) {
        if (event.type === "text_delta") {
          responseText += event.delta;
          request.onEvent?.({ type: "text_delta", delta: event.delta });
        } else if (event.type === "tool_call") {
          if (!capabilities.structuredToolCalling) {
            throw new Error(`Provider ${request.provider.id} emitted a tool call without declaring support`);
          }
          pendingCalls.push(event);
        } else if (event.type === "provider_error") {
          throw new Error(`${event.code}: ${event.message}`);
        }
      }

      if (pendingCalls.length === 0) {
        if (responseText) input.push({ type: "message", role: "assistant", content: responseText });
        request.onEvent?.({ type: "turn_completed", text: responseText });
        return { text: responseText, toolCalls, input };
      }

      if (responseText) input.push({ type: "message", role: "assistant", content: responseText });

      for (const call of pendingCalls) {
        if (request.signal?.aborted) throw request.signal.reason ?? new Error("Agent turn cancelled");
        if (toolCalls.length >= maxToolCalls) throw new Error(`Agent tool-call limit exceeded (${maxToolCalls})`);

        const binding = bindings.get(call.name);
        let output: string;
        let record: AgentToolCallRecord;

        if (!binding) {
          output = JSON.stringify({ error: "unknown_tool", message: `Unknown tool: ${call.name}` });
          record = { callId: call.callId, providerName: call.name, status: "failed", error: "unknown_tool" };
        } else {
          let args: Record<string, unknown>;
          try {
            const parsed: unknown = JSON.parse(call.argumentsJson);
            if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
              throw new Error("Tool arguments must be a JSON object");
            }
            args = parsed as Record<string, unknown>;
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            output = JSON.stringify({ error: "invalid_arguments", message });
            record = {
              callId: call.callId,
              providerName: call.name,
              serverId: binding.serverId,
              toolName: binding.toolName,
              status: "invalid",
              error: message
            };
            input.push({ type: "function_call", call_id: call.callId, name: call.name, arguments: call.argumentsJson });
            input.push({ type: "function_call_output", call_id: call.callId, output });
            toolCalls.push(record);
            request.onEvent?.({ type: "tool_call_completed", callId: call.callId, status: record.status });
            continue;
          }

          const validationError = this.validateArguments(binding.descriptor.inputSchema, args);
          if (validationError) {
            const message = validationError;
            output = JSON.stringify({ error: "schema_validation_failed", message });
            record = {
              callId: call.callId,
              providerName: call.name,
              serverId: binding.serverId,
              toolName: binding.toolName,
              status: "invalid",
              error: message
            };
          } else {
            const permissionContext = {
              conversationId: request.conversationId,
              tool: binding.descriptor,
              arguments: args
            };
            const decision = await request.permissionPolicy.authorize(permissionContext);
            let approved = decision === "allow";
            if (decision === "confirm") {
              request.onEvent?.({
                type: "approval_required",
                callId: call.callId,
                serverId: binding.serverId,
                toolName: binding.toolName
              });
              approved = await awaitWithAbort(request.approvalHandler?.(permissionContext) ?? Promise.resolve(false), request.signal);
            }

            request.onEvent?.({
              type: "tool_call_started",
              callId: call.callId,
              serverId: binding.serverId,
              toolName: binding.toolName
            });

            if (!approved) {
              output = JSON.stringify({ error: "permission_denied", message: "The user did not approve this tool call." });
              record = {
                callId: call.callId,
                providerName: call.name,
                serverId: binding.serverId,
                toolName: binding.toolName,
                status: "denied",
                error: "permission_denied"
              };
            } else {
              try {
                const result = await request.mcpHost.callTool(binding.serverId, binding.toolName, args, {
                  signal: request.signal
                });
                output = serializeResult(result);
                record = {
                  callId: call.callId,
                  providerName: call.name,
                  serverId: binding.serverId,
                  toolName: binding.toolName,
                  status: result.isError ? "failed" : "completed",
                  result,
                  ...(result.isError ? { error: "mcp_tool_error" } : {})
                };
              } catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                output = JSON.stringify({ error: "mcp_call_failed", message });
                record = {
                  callId: call.callId,
                  providerName: call.name,
                  serverId: binding.serverId,
                  toolName: binding.toolName,
                  status: "failed",
                  error: message
                };
              }
            }
          }
        }

        input.push({
          type: "function_call",
          call_id: call.callId,
          name: call.name,
          arguments: call.argumentsJson,
          ...(call.namespace ? { namespace: call.namespace } : {})
        });
        input.push({ type: "function_call_output", call_id: call.callId, output });
        toolCalls.push(record);
        request.onEvent?.({ type: "tool_call_completed", callId: call.callId, status: record.status });
      }
    }

    throw new Error(`Agent iteration limit exceeded (${maxIterations})`);
  }
}
