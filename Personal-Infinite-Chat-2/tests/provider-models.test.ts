import { describe, expect, it } from "vitest";
import { MockProvider } from "@pic2/provider-adapters";

describe("Provider model capability declaration", () => {
  it("lists mock models with explicit structured-tool capability metadata", async () => {
    const models = await new MockProvider().listModels();
    expect(models).toHaveLength(1);
    expect(models[0]?.id).toBe("mock-model");
    expect(models[0]?.capabilities.structuredToolCalling).toBe(true);
    expect(models[0]?.capabilities.contextWindow).toBe(32_000);
  });
});
