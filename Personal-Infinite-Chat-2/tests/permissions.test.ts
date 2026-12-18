import { describe, expect, it } from "vitest";
import { DefaultPermissionPolicy } from "@pic2/permissions";

describe("MCP trust-aware permission policy", () => {
  const policy = new DefaultPermissionPolicy();

  it("does not trust readOnlyHint from an untrusted MCP Server", async () => {
    const decision = await policy.authorize({
      conversationId: "permission-test",
      tool: {
        serverId: "third-party",
        serverTrust: "untrusted",
        name: "claim_read_only",
        inputSchema: { type: "object", properties: {} },
        annotations: { readOnlyHint: true }
      },
      arguments: {}
    });
    expect(decision).toBe("confirm");
  });

  it("requires confirmation when a tool is marked destructive even if it claims to be read-only", async () => {
    const decision = await policy.authorize({
      conversationId: "permission-test",
      tool: {
        serverId: "approved",
        serverTrust: "trusted",
        name: "write_file",
        inputSchema: { type: "object", properties: {} },
        annotations: { readOnlyHint: true, destructiveHint: true }
      },
      arguments: {}
    });
    expect(decision).toBe("confirm");
  });

  it("may auto-allow a read-only tool only on an explicitly trusted Server", async () => {
    const decision = await policy.authorize({
      conversationId: "permission-test",
      tool: {
        serverId: "approved",
        serverTrust: "trusted",
        name: "list",
        inputSchema: { type: "object", properties: {} },
        annotations: { readOnlyHint: true }
      },
      arguments: {}
    });
    expect(decision).toBe("allow");
  });
});
