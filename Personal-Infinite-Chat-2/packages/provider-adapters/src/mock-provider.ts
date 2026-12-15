import type { ProviderAdapter, ProviderCapabilities, ProviderEvent, ProviderModel, ProviderRequest } from "@pic2/core";

export class MockProvider implements ProviderAdapter {
  readonly id = "mock-structured";

  async listModels(): Promise<ProviderModel[]> {
    return [{
      id: "mock-model",
      displayName: "Mock Structured Model",
      contextWindow: 32_000,
      capabilities: this.capabilitiesFor("mock-model")
    }];
  }

  capabilitiesFor(_modelId: string): ProviderCapabilities {
    return {
      streaming: true,
      structuredToolCalling: true,
      toolSchemaMode: "mock",
      cancellation: true,
      usageReporting: true,
      contextWindow: 32_000
    };
  }

  async *stream(request: ProviderRequest): AsyncIterable<ProviderEvent> {
    if (request.signal?.aborted) throw request.signal.reason ?? new Error("Aborted");

    const priorOutput = [...request.input].reverse().find(item => item.type === "function_call_output");
    if (priorOutput?.type === "function_call_output") {
      let text = "MCP tool completed.";
      try {
        const payload = JSON.parse(priorOutput.output) as {
          result?: { content?: Array<{ type?: string; text?: string }> };
        };
        const content = payload.result?.content?.find(item => item.type === "text")?.text;
        if (content) text = `MCP tool completed: ${content}`;
      } catch {
        text = "MCP tool completed; output was not JSON.";
      }
      yield { type: "text_delta", delta: text };
      yield { type: "response_completed" };
      return;
    }

    const tool = request.tools[0];
    if (!tool) {
      yield { type: "text_delta", delta: "No MCP tools are currently available." };
      yield { type: "response_completed" };
      return;
    }

    yield {
      type: "tool_call",
      callId: "mock-call-1",
      name: tool.name,
      argumentsJson: JSON.stringify({ text: "hello from PIC2" })
    };
    yield { type: "response_completed" };
  }
}
