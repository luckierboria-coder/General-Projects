import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { ProviderAdapter, ProviderCapabilities, ProviderEvent, ProviderInputItem, ProviderModel, ProviderRequest } from "@pic2/core";
import { McpHost } from "@pic2/mcp-host";
import { AgentRuntime } from "@pic2/agent-runtime";
import { DefaultPermissionPolicy } from "@pic2/permissions";

class WriteFileProvider implements ProviderAdapter {
  readonly id = "filesystem-approval-test";
  async listModels(): Promise<ProviderModel[]> {
    return [{ id: "test", displayName: "Test", capabilities: this.capabilitiesFor("test") }];
  }
  capabilitiesFor(_modelId: string): ProviderCapabilities {
    return { streaming: true, structuredToolCalling: true, toolSchemaMode: "mock", cancellation: true, usageReporting: false };
  }
  async *stream(request: ProviderRequest): AsyncIterable<ProviderEvent> {
    const hasOutput = request.input.some(item => item.type === "function_call_output");
    if (hasOutput) {
      yield { type: "text_delta", delta: "finished" };
      yield { type: "response_completed" };
      return;
    }
    const tool = request.tools.find(item => item.name === "mcp_filesystem_write_file");
    if (!tool) throw new Error("write_file tool was not advertised");
    yield {
      type: "tool_call",
      callId: "write-file-call",
      name: tool.name,
      argumentsJson: JSON.stringify({ path: "approval-test.txt", content: "approved", overwrite: false })
    };
    yield { type: "response_completed" };
  }
}

describe("filesystem write approval boundary", () => {
  let workspace = "";
  let host: McpHost | undefined;

  afterEach(async () => {
    await host?.dispose();
    host = undefined;
    if (workspace) await rm(workspace, { recursive: true, force: true });
  });

  async function setup(): Promise<void> {
    workspace = await mkdtemp(path.join(os.tmpdir(), "pic2-write-approval-"));
    host = new McpHost({ unsafeDirectLaunchForTests: true });
    host.registerServer({
      id: "filesystem",
      name: "Workspace filesystem",
      command: process.execPath,
      args: [path.resolve("mcp-servers/filesystem/dist/index.js")],
      cwd: process.cwd(),
      env: { PIC2_WORKSPACE_ROOT: workspace },
      trustLevel: "trusted",
      startupTimeoutMs: 15_000
    });
    const status = await host.startServer("filesystem");
    expect(status.state).toBe("connected");
  }

  it("does not write when explicit user approval is absent", async () => {
    await setup();
    const runtime = new AgentRuntime();
    const result = await runtime.run({
      conversationId: "approval-denied",
      model: "test",
      userMessage: "write a file",
      provider: new WriteFileProvider(),
      mcpHost: host!,
      permissionPolicy: new DefaultPermissionPolicy()
    });
    expect(result.toolCalls[0]?.status).toBe("denied");
    await expect(readFile(path.join(workspace, "approval-test.txt"), "utf8")).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("cancels safely while waiting for approval", async () => {
    await setup();
    const runtime = new AgentRuntime();
    const controller = new AbortController();
    await expect(runtime.run({
      conversationId: "approval-cancelled",
      model: "test",
      userMessage: "write a file",
      provider: new WriteFileProvider(),
      mcpHost: host!,
      permissionPolicy: new DefaultPermissionPolicy(),
      approvalHandler: () => new Promise<boolean>(() => undefined),
      signal: controller.signal,
      onEvent: event => {
        if (event.type === "approval_required") controller.abort(new Error("user cancelled approval"));
      }
    })).rejects.toThrow("user cancelled approval");
    await expect(readFile(path.join(workspace, "approval-test.txt"), "utf8")).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("writes only after the approval handler explicitly approves", async () => {
    await setup();
    const runtime = new AgentRuntime();
    const result = await runtime.run({
      conversationId: "approval-granted",
      model: "test",
      userMessage: "write a file",
      provider: new WriteFileProvider(),
      mcpHost: host!,
      permissionPolicy: new DefaultPermissionPolicy(),
      approvalHandler: async context => context.tool.name === "write_file"
    });
    expect(result.toolCalls[0]?.status).toBe("completed");
    expect(await readFile(path.join(workspace, "approval-test.txt"), "utf8")).toBe("approved");
  });
});
