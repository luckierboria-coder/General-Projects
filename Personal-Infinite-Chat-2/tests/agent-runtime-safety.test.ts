import { describe, expect, it, vi } from "vitest";
import type { ProviderAdapter, ProviderCapabilities, ProviderEvent, ProviderModel, ProviderRequest } from "@pic2/core";
import type { McpHost } from "@pic2/mcp-host";
import { AgentRuntime } from "@pic2/agent-runtime";
import type { PermissionPolicy } from "@pic2/permissions";

class SingleCallProvider implements ProviderAdapter {
  readonly id = "agent-safety-test";
  constructor(private readonly argumentsJson: string, private readonly name = "mcp_test_safe_tool") {}
  async listModels(): Promise<ProviderModel[]> {
    return [{ id: "test", displayName: "Test", capabilities: this.capabilitiesFor("test") }];
  }
  capabilitiesFor(_modelId: string): ProviderCapabilities {
    return { streaming: true, structuredToolCalling: true, toolSchemaMode: "mock", cancellation: true, usageReporting: false };
  }
  async *stream(request: ProviderRequest): AsyncIterable<ProviderEvent> {
    if (request.input.some(item => item.type === "function_call_output")) {
      yield { type: "text_delta", delta: "Rejected safely." };
      yield { type: "response_completed" };
      return;
    }
    yield { type: "tool_call", callId: "safety-call", name: this.name, argumentsJson: this.argumentsJson };
    yield { type: "response_completed" };
  }
}

describe("Agent Runtime tool-call validation boundary", () => {
  const descriptor = {
    serverId: "test",
    serverTrust: "trusted" as const,
    name: "safe_tool",
    inputSchema: {
      $schema: "https://json-schema.org/draft/2020-12/schema",
      type: "object",
      properties: { count: { type: "integer", minimum: 1 } },
      required: ["count"],
      additionalProperties: false
    },
    annotations: { readOnlyHint: true }
  };

  function setup() {
    const callTool = vi.fn(async () => ({ content: [{ type: "text", text: "called" }] }));
    const host = {
      getToolCatalog: () => [descriptor],
      callTool
    } as unknown as McpHost;
    const policy: PermissionPolicy = { authorize: async () => "allow" };
    return { host, callTool, policy };
  }

  it("rejects arguments that do not satisfy the advertised JSON Schema before MCP execution", async () => {
    const { host, callTool, policy } = setup();
    const result = await new AgentRuntime().run({
      conversationId: "schema-reject",
      model: "test",
      userMessage: "invoke the tool",
      provider: new SingleCallProvider(JSON.stringify({ count: 0 })),
      mcpHost: host,
      permissionPolicy: policy
    });
    expect(result.toolCalls[0]?.status).toBe("invalid");
    expect(result.toolCalls[0]?.error).toContain("must be >= 1");
    expect(callTool).not.toHaveBeenCalled();
  });

  it("rejects malformed JSON arguments before MCP execution", async () => {
    const { host, callTool, policy } = setup();
    const result = await new AgentRuntime().run({
      conversationId: "malformed-json",
      model: "test",
      userMessage: "invoke the tool",
      provider: new SingleCallProvider("{not-json"),
      mcpHost: host,
      permissionPolicy: policy
    });
    expect(result.toolCalls[0]?.status).toBe("invalid");
    expect(result.toolCalls[0]?.error).toBeTruthy();
    expect(callTool).not.toHaveBeenCalled();
  });

  it("does not route an unknown provider tool name to an MCP server", async () => {
    const { host, callTool, policy } = setup();
    const result = await new AgentRuntime().run({
      conversationId: "unknown-tool",
      model: "test",
      userMessage: "invoke the tool",
      provider: new SingleCallProvider("{}", "mcp_test_not_registered"),
      mcpHost: host,
      permissionPolicy: policy
    });
    expect(result.toolCalls[0]?.status).toBe("failed");
    expect(result.toolCalls[0]?.error).toBe("unknown_tool");
    expect(callTool).not.toHaveBeenCalled();
  });
});
