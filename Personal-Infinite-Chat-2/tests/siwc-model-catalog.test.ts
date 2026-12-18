import { describe, expect, it } from "vitest";
import { parseSiwcModelCatalog, buildSiwcInput, reasoningRequestOptions } from "../packages/provider-adapters/src/responses-provider.js";

describe("SIWC model catalog", () => {
  it("shows only account-visible models and preserves server display names", () => {
    const models = parseSiwcModelCatalog({
      models: [
        { slug: "gpt-6.2-sol", display_name: "GPT-6.2 Sol", visibility: "list" },
        { slug: "internal-model", display_name: "Internal", visibility: "hidden" },
        { slug: "legacy-model", display_name: "Legacy", visibility: "list" }
      ]
    });

    expect(models.map(model => [model.id, model.displayName])).toEqual([
      ["gpt-6.2-sol", "GPT-6.2 Sol"],
      ["legacy-model", "Legacy"]
    ]);
    expect(models[0]?.capabilities).toMatchObject({
      structuredToolCalling: true,
      toolSchemaMode: "additional_tools",
      contextWindow: 1_050_000,
      defaultReasoningEffort: "low",
      reasoningEfforts: ["low", "medium", "high", "xhigh", "max"]
    });
    expect(models[1]?.capabilities.structuredToolCalling).toBe(false);
  });

  it("rejects malformed catalog payloads rather than silently showing an empty list", () => {
    expect(() => parseSiwcModelCatalog({ data: [] })).toThrow(/invalid shape/);
  });

  it("uses official additional_tools input item for local function tools", () => {
    const input = buildSiwcInput(
      [{ type: "message", role: "user", content: "Inspect this project" }],
      [{ name: "mcp_workspace_list", parameters: { type: "object", properties: {} } }]
    );

    expect(input[0]).toMatchObject({
      type: "additional_tools",
      role: "developer",
      tools: [{ type: "function", name: "mcp_workspace_list" }]
    });
  });
});

describe("GPT-6.2 Sol reasoning defaults", () => {
  it("defaults to low effort for Instant-like latency without claiming ChatGPT Instant equivalence", () => {
    expect(reasoningRequestOptions("gpt-6.2-sol", undefined, () => undefined)).toEqual({
      reasoning: { effort: "low" }
    });
  });

  it("allows a per-request effort override", () => {
    expect(reasoningRequestOptions("gpt-6.2-sol", "high", () => undefined)).toEqual({
      reasoning: { effort: "high" }
    });
  });

  it("does not invent reasoning settings for unverified models", () => {
    expect(reasoningRequestOptions("unknown-model", undefined, () => undefined)).toEqual({});
  });
});
