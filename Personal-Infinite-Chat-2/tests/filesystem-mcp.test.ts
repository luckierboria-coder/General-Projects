import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { McpHost } from "@pic2/mcp-host";

describe("filesystem MCP STDIO integration", () => {
  let workspace = "";
  let host: McpHost | undefined;

  afterEach(async () => {
    await host?.dispose();
    host = undefined;
    if (workspace) await rm(workspace, { recursive: true, force: true });
  });

  it("discovers tools and reads only within the authorized workspace", async () => {
    workspace = await mkdtemp(path.join(os.tmpdir(), "pic2-filesystem-mcp-"));
    await writeFile(path.join(workspace, "note.txt"), "PIC2 workspace probe", "utf8");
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
    expect(status.tools).toBeGreaterThanOrEqual(5);
    const read = await host.callTool("filesystem", "read_file", { path: "note.txt" });
    expect(JSON.stringify(read.content)).toContain("PIC2 workspace probe");
    const outside = await host.callTool("filesystem", "read_file", { path: "../outside.txt" });
    expect(outside.isError).toBe(true);
  });
});
