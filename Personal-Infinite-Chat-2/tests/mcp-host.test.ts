import { describe, expect, it } from "vitest";
import { McpHost } from "@pic2/mcp-host";

describe("MCP Host process-launch safety", () => {
  it("refuses direct process spawning unless the explicit test-only override is set", async () => {
    const host = new McpHost();
    host.registerServer({
      id: "blocked",
      name: "Must not launch",
      command: process.execPath,
      args: [],
      trustLevel: "trusted"
    });
    await expect(host.startServer("blocked")).rejects.toThrow(/disabled until the Windows AppContainer Process Broker/);
    await host.dispose();
  });
});


it("rejects secret-like environment variables until OS-vault references are implemented", () => {
  const host = new McpHost({ unsafeDirectLaunchForTests: true });
  expect(() => host.registerServer({
    id: "secret-env",
    name: "Must not receive secrets",
    command: process.execPath,
    env: { OPENAI_API_KEY: "must-never-be-stored-here" }
  })).toThrow(/Sensitive environment variable OPENAI_API_KEY/);
});
