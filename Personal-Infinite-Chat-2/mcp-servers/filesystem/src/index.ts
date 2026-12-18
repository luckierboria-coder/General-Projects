import { randomUUID } from "node:crypto";
import { open, readFile, readdir, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { McpServer } from "@modelcontextprotocol/server";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import * as z from "zod/v4";
import { WorkspacePathGuard } from "./path-guard.js";

const MAX_READ_BYTES = 256 * 1024;
const MAX_SEARCH_FILE_BYTES = 1024 * 1024;
const MAX_RESULTS = 200;
const root = process.env.PIC2_WORKSPACE_ROOT;
if (!root) throw new Error("PIC2_WORKSPACE_ROOT is required; refusing to start without an authorized workspace");
const guard = await WorkspacePathGuard.create(root);
const server = new McpServer({ name: "pic2-filesystem", version: "0.1.0" });

server.registerTool("list_directory", {
  description: "List entries in a directory inside the authorized workspace. Symbolic links are reported but never followed.",
  inputSchema: z.object({ path: z.string().default(".") }),
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true }
}, async ({ path: userPath }) => {
  const directory = await guard.existing(userPath);
  const entries = await readdir(directory, { withFileTypes: true });
  const result = entries.map(entry => ({
    name: entry.name,
    type: entry.isSymbolicLink() ? "symlink" : entry.isDirectory() ? "directory" : entry.isFile() ? "file" : "other"
  }));
  return { content: [{ type: "text", text: JSON.stringify({ path: path.relative(guard.root, directory), entries: result }) }] };
});

server.registerTool("read_file", {
  description: "Read a UTF-8 text file inside the authorized workspace (maximum 256 KiB).",
  inputSchema: z.object({ path: z.string(), maxBytes: z.number().int().min(1).max(MAX_READ_BYTES).default(MAX_READ_BYTES) }),
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true }
}, async ({ path: userPath, maxBytes }) => {
  const filePath = await guard.existing(userPath);
  const info = await stat(filePath);
  if (!info.isFile()) throw new Error("Requested path is not a regular file");
  if (info.size > maxBytes) throw new Error(`File exceeds read limit (${maxBytes} bytes); use search or a narrower file`);
  const data = await readFile(filePath);
  if (data.includes(0)) throw new Error("Binary files are not supported by read_file");
  return { content: [{ type: "text", text: data.toString("utf8") }] };
});

server.registerTool("search_files", {
  description: "Recursively search file and directory names in the authorized workspace. Symlinks are never traversed.",
  inputSchema: z.object({
    query: z.string().min(1).max(256),
    path: z.string().default("."),
    maxResults: z.number().int().min(1).max(MAX_RESULTS).default(100)
  }),
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true }
}, async ({ query, path: userPath, maxResults }) => {
  const start = await guard.existing(userPath);
  const results: string[] = [];
  const visit = async (directory: string, depth: number): Promise<void> => {
    if (depth > 32 || results.length >= maxResults) return;
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      if (results.length >= maxResults) break;
      if (entry.name.toLowerCase().includes(query.toLowerCase())) {
        results.push(path.relative(guard.root, path.join(directory, entry.name)));
      }
      if (entry.isDirectory() && !entry.isSymbolicLink() && !["node_modules", ".git"].includes(entry.name)) {
        await visit(path.join(directory, entry.name), depth + 1);
      }
    }
  };
  await visit(start, 0);
  return { content: [{ type: "text", text: JSON.stringify({ results, truncated: results.length >= maxResults }) }] };
});

server.registerTool("search_content", {
  description: "Search UTF-8 text files in the authorized workspace. Skips symlinks, binary files, node_modules and .git; each file is limited to 1 MiB.",
  inputSchema: z.object({
    query: z.string().min(1).max(1024),
    path: z.string().default("."),
    maxResults: z.number().int().min(1).max(MAX_RESULTS).default(50)
  }),
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true }
}, async ({ query, path: userPath, maxResults }) => {
  const start = await guard.existing(userPath);
  const results: Array<{ path: string; line: number; text: string }> = [];
  const visit = async (directory: string, depth: number): Promise<void> => {
    if (depth > 32 || results.length >= maxResults) return;
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      if (results.length >= maxResults) break;
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory() && !entry.isSymbolicLink() && !["node_modules", ".git"].includes(entry.name)) {
        await visit(fullPath, depth + 1);
      } else if (entry.isFile() && !entry.isSymbolicLink()) {
        try {
          const info = await stat(fullPath);
          if (info.size > MAX_SEARCH_FILE_BYTES) continue;
          const bytes = await readFile(fullPath);
          if (bytes.includes(0)) continue;
          const lines = bytes.toString("utf8").split(/\r?\n/);
          for (let index = 0; index < lines.length && results.length < maxResults; index += 1) {
            if (lines[index]!.toLowerCase().includes(query.toLowerCase())) {
              results.push({ path: path.relative(guard.root, fullPath), line: index + 1, text: lines[index]!.slice(0, 1000) });
            }
          }
        } catch { /* Files that disappear or become unreadable during a search are skipped. */ }
      }
    }
  };
  await visit(start, 0);
  return { content: [{ type: "text", text: JSON.stringify({ results, truncated: results.length >= maxResults }) }] };
});

server.registerTool("write_file", {
  description: "Create or replace a UTF-8 text file inside the authorized workspace. Agent Runtime must obtain explicit user approval before calling this tool.",
  inputSchema: z.object({
    path: z.string().min(1),
    content: z.string().max(1024 * 1024),
    overwrite: z.boolean().default(false)
  }),
  annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false }
}, async ({ path: userPath, content, overwrite }) => {
  const target = await guard.targetForWrite(userPath);
  const temp = path.join(path.dirname(target), `.pic2-${randomUUID()}.tmp`);
  if (!overwrite) {
    const handle = await open(target, "wx");
    try { await handle.writeFile(content, "utf8"); await handle.sync(); }
    finally { await handle.close(); }
  } else {
    const handle = await open(temp, "wx");
    try { await handle.writeFile(content, "utf8"); await handle.sync(); }
    finally { await handle.close(); }
    try { await rename(temp, target); }
    catch (error) { await rm(temp, { force: true }); throw error; }
  }
  return { content: [{ type: "text", text: JSON.stringify({ written: true, path: path.relative(guard.root, target), bytes: Buffer.byteLength(content, "utf8") }) }] };
});

await server.connect(new StdioServerTransport());
