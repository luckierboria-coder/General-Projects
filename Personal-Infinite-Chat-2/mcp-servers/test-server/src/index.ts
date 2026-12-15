import { McpServer } from "@modelcontextprotocol/server";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import * as z from "zod/v4";

const server = new McpServer({ name: "pic2-test-server", version: "0.1.0" });

server.registerTool(
  "echo",
  {
    description: "Return the supplied text unchanged for PIC2 integration tests.",
    inputSchema: z.object({ text: z.string() }),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true }
  },
  async ({ text }) => ({
    content: [{ type: "text", text: `echo:${text}` }]
  })
);

await server.connect(new StdioServerTransport());
