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
