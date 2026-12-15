import { afterAll, describe, expect, it } from "vitest";
import { resolve } from "node:path";
import { McpHost } from "@pic2/mcp-host";
import { AgentRuntime } from "@pic2/agent-runtime";
import { MockProvider } from "@pic2/provider-adapters";
import { DefaultPermissionPolicy } from "@pic2/permissions";

describe("M1 structured Agent + MCP STDIO integration", () => {
  const host = new McpHost({ unsafeDirectLaunchForTests: true });

  afterAll(async () => {
    await host.dispose();
  });

  it("discovers a real MCP tool, calls it and returns the tool result to the Provider", async () => {
    const serverPath = resolve(process.cwd(), "mcp-servers/test-server/dist/index.js");
    host.registerServer({
      id: "test",
      name: "PIC2 test MCP Server",
      command: process.execPath,
      args: [serverPath],
      cwd: process.cwd(),
      env: {},
      trustLevel: "trusted",
      startupTimeoutMs: 15_000,
      toolTimeoutMs: 10_000
    });

    const status = await host.startServer("test");
    expect(status.state).toBe("connected");

    const catalog = host.getToolCatalog();
    expect(catalog.some(tool => tool.serverId === "test" && tool.name === "echo")).toBe(true);

    const runtime = new AgentRuntime();
    const result = await runtime.run({
      conversationId: "m1-integration",
      model: "mock-model",
      userMessage: "Use the MCP echo tool.",
      provider: new MockProvider(),
      mcpHost: host,
      permissionPolicy: new DefaultPermissionPolicy()
    });

    expect(result.toolCalls).toHaveLength(1);
    expect(result.toolCalls[0]?.status).toBe("completed");
    expect(result.text).toContain("echo:hello from PIC2");
  });
});
