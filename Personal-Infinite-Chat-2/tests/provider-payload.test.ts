import { describe, expect, it } from "vitest";
import { buildSiwcInput } from "@pic2/provider-adapters";

describe("SIWC Responses tool payload", () => {
  it("uses the documented additional_tools input item rather than a text JSON proposal", () => {
    const input = buildSiwcInput(
      [{ type: "message", role: "user", content: "Inspect this workspace." }],
      [{
        name: "mcp_workspace_list",
        description: "List files in the authorized workspace",
        parameters: {
          type: "object",
          properties: { path: { type: "string" } },
          required: ["path"],
          additionalProperties: false
        }
      }]
    );

    expect(input[0]?.type).toBe("additional_tools");
    if (input[0]?.type === "additional_tools") {
      expect(input[0].role).toBe("developer");
      expect(input[0].tools[0]?.type).toBe("function");
      expect(input[0].tools[0]?.name).toBe("mcp_workspace_list");
    }
    expect(input.some(item => item.type === "function_call")).toBe(false);
  });
});
