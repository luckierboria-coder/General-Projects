import { createHash, randomUUID } from "node:crypto";
import { constants as fsConstants } from "node:fs";
import { spawn, type ChildProcess } from "node:child_process";
import { link, lstat, open, opendir, realpath, rename, stat, unlink, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, resolve, sep, win32 } from "node:path";
import type { PicDatabase } from "./database.js";
import type { LocalToolDefinition, LocalToolExecution, LocalToolName, LocalWorkspace } from "../shared/api.js";

const SETTINGS_KEY = "local-agent.workspace-roots.v1";
const MAX_WORKSPACES = 16;
const MAX_FILE_BYTES = 1024 * 1024;
const MAX_OUTPUT_BYTES = 256 * 1024;
const MAX_DIRECTORY_ENTRIES = 500;
const MAX_RUNNING = 4;
const MAX_PROCESS_TIMEOUT_MS = 5 * 60 * 1000;

type ApprovalKind = "write_file" | "execute_process" | "execute_powershell";
export interface LocalAgentApproval {
  toolCallId: string;
  kind: ApprovalKind;
  workspacePath: string;
  targetPath?: string;
  byteLength?: number;
  overwrite?: boolean;
  preview?: string;
  commandPreview?: string;
  cwd?: string;
}
type ApprovalHandler = (request: LocalAgentApproval, signal: AbortSignal) => Promise<boolean>;
type ActiveExecution = { controller: AbortController };

function fail(code: string): never {
  throw Object.assign(new Error(code), { code });
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function isWithin(root: string, target: string): boolean {
  const rel = relative(root, target);
  return rel === "" || (rel !== ".." && !rel.startsWith(".." + sep) && !isAbsolute(rel));
}
function workspaceId(path: string): string {
  const normalized = process.platform === "win32" ? path.toLowerCase() : path;
  return createHash("sha256").update(normalized).digest("hex").slice(0, 20);
}
function sensitivePath(root: string, target: string): boolean {
  const parts = relative(root, target).split(sep).map(part => part.toLowerCase());
  return parts.some(part =>
    [".git",".ssh",".aws",".azure",".gnupg",".kube",".codex",".config","siwc","personal infinite chat"].includes(part) ||
    /^(?:api-keys\.enc|pic.*\.sqlite(?:-wal|-shm)?|device\.id|chatgpt-(?:auth|host)\.json|credentials(?:\.json)?)$/i.test(part) ||
    part === ".env" || part.startsWith(".env.") ||
    part === ".npmrc" || part === ".pypirc" || part === ".netrc" ||
    part === "id_rsa" || part === "id_ed25519" ||
    /\.(pem|key|p12|pfx|kdbx)$/i.test(part)
  );
}
function previewArguments(executable: string, args: string[]): string {
  const output = [JSON.stringify(executable)];
  let redactNext = false;
  for (const arg of args) {
    if (redactNext) {
      output.push("••••");
      redactNext = false;
      continue;
    }
    if (/^--?(?:password|token|api[-_]?key|secret|credential)$/i.test(arg)) {
      output.push(arg);
      redactNext = true;
    } else if (/^--?(?:password|token|api[-_]?key|secret|credential)=/i.test(arg)) {
      output.push(arg.split("=", 1)[0] + "=••••");
    } else if (/sk-[A-Za-z0-9_-]{12,}|Bearer\s+\S+/i.test(arg)) {
      output.push("••••");
    } else {
      output.push(JSON.stringify(arg));
    }
  }
  return output.join(" ");
}

const TOOL_DEFINITIONS: LocalToolDefinition[] = [
  {
    type: "function", name: "pic_list_directory", strict: true, approval: "none",
    description: "List files and directories inside a user-approved PIC workspace. Use relative_path='.' for its root.",
    parameters: {
      type: "object",
      properties: { workspace_id: { type: "string" }, relative_path: { type: "string" } },
      required: ["workspace_id", "relative_path"], additionalProperties: false
    }
  },
  {
    type: "function", name: "pic_read_file", strict: true, approval: "none",
    description: "Read a UTF-8 text file inside a user-approved PIC workspace. Sensitive credential files are blocked.",
    parameters: {
      type: "object",
      properties: { workspace_id: { type: "string" }, relative_path: { type: "string" } },
      required: ["workspace_id", "relative_path"], additionalProperties: false
    }
  },
  {
    type: "function", name: "pic_write_file", strict: true, approval: "per-call",
    description: "Write a UTF-8 text file inside a user-approved PIC workspace. The user must approve every write.",
    parameters: {
      type: "object",
      properties: {
        workspace_id: { type: "string" }, relative_path: { type: "string" },
        content: { type: "string" }, overwrite: { type: "boolean" }
      },
      required: ["workspace_id", "relative_path", "content", "overwrite"], additionalProperties: false
    }
  },
  {
    type: "function", name: "pic_execute_process", strict: true, approval: "per-call",
    description: "Run one executable with an argument array and no shell inside a user-approved workspace. The user must approve every run.",
    parameters: {
      type: "object",
      properties: {
        workspace_id: { type: "string" }, executable: { type: "string" },
        args: { type: "array", items: { type: "string" } },
        working_directory: { type: "string" }, timeout_ms: { type: "integer" }
      },
      required: ["workspace_id", "executable", "args", "working_directory", "timeout_ms"],
      additionalProperties: false
    }
  },
  {
    type: "function", name: "pic_execute_powershell", strict: true, approval: "per-call",
    description: "Run a PowerShell script in a user-approved workspace. This is arbitrary code execution and requires explicit approval every time.",
    parameters: {
      type: "object",
      properties: {
        workspace_id: { type: "string" }, script: { type: "string" },
        working_directory: { type: "string" }, timeout_ms: { type: "integer" }
      },
      required: ["workspace_id", "script", "working_directory", "timeout_ms"],
      additionalProperties: false
    }
  }
];

export class LocalAgentService {
  private readonly db: PicDatabase;
  private readonly localProfileId: string;
  private readonly requestApproval: ApprovalHandler;
  private readonly forbidden: readonly string[];
  private readonly active = new Map<string, ActiveExecution>();

  constructor(db: PicDatabase, localProfileId: string, requestApproval: ApprovalHandler, forbidden: readonly string[] = []) {
    this.db = db;
    this.localProfileId = localProfileId;
    this.requestApproval = requestApproval;
    this.forbidden = forbidden;
  }

  listTools(): LocalToolDefinition[] {
    return TOOL_DEFINITIONS.map(tool => structuredClone(tool));
  }

  private readStoredPaths(): string[] {
    const row = this.db.prepare("SELECT value_json FROM settings WHERE local_profile_id=? AND key=?")
      .get(this.localProfileId, SETTINGS_KEY) as { value_json: string } | undefined;
    if (!row) return [];
    let value: unknown;
    try { value = JSON.parse(row.value_json); } catch { fail("local_agent_settings_invalid"); }
    if (!Array.isArray(value) || value.length > MAX_WORKSPACES ||
        value.some(item => typeof item !== "string" || !item.length)) fail("local_agent_settings_invalid");
    return value as string[];
  }

  private savePaths(paths: string[]): void {
    this.db.prepare("INSERT INTO settings(local_profile_id,key,value_json,updated_at) " +
      "VALUES(?,?,?,?) ON CONFLICT(local_profile_id,key) DO UPDATE SET " +
      "value_json=excluded.value_json,updated_at=excluded.updated_at")
      .run(this.localProfileId, SETTINGS_KEY, JSON.stringify(paths), new Date().toISOString());
  }

  async listWorkspaces(): Promise<LocalWorkspace[]> {
    const paths = this.readStoredPaths();
    const result: LocalWorkspace[] = [];
    for (const storedPath of paths) {
      let available = false;
      try {
        const canonical = await realpath(storedPath);
        const info = await stat(canonical);
        available = info.isDirectory();
      } catch { /* Keep the saved entry visible so the user can remove or reselect it. */ }
      result.push({
        id: workspaceId(storedPath), label: basename(storedPath) || storedPath,
        path: storedPath, available
      });
    }
    return result;
  }

  async addWorkspaces(paths: unknown): Promise<LocalWorkspace[]> {
    if (!Array.isArray(paths) || paths.length > MAX_WORKSPACES ||
        paths.some(path => typeof path !== "string" || !path.length)) fail("local_agent_invalid_workspace");
    const current = this.readStoredPaths();
    const next = [...current];
    for (const input of paths as string[]) {
      let canonical: string;
      try { canonical = await realpath(input); } catch { fail("local_agent_workspace_unavailable"); }
      const info = await stat(canonical);
      if (!info.isDirectory()) fail("local_agent_workspace_not_directory");
      if ((process.platform==="win32" && !/^[a-z]:[\\/]/i.test(canonical)) || canonical===dirname(canonical) || this.forbidden.some(path=>isWithin(path,canonical)||isWithin(canonical,path)))
        fail("local_agent_sensitive_path_blocked");
      const normalized = process.platform === "win32" ? canonical.toLowerCase() : canonical;
      if (!next.some(existing => (process.platform === "win32" ? existing.toLowerCase() : existing) === normalized)) {
        next.push(canonical);
      }
    }
    if (next.length > MAX_WORKSPACES) fail("local_agent_workspace_limit");
    this.savePaths(next);
    return this.listWorkspaces();
  }

  async removeWorkspace(id: unknown): Promise<LocalWorkspace[]> {
    if (typeof id !== "string" || !/^[a-f0-9]{20}$/.test(id)) fail("local_agent_invalid_workspace");
    const next = this.readStoredPaths().filter(path => workspaceId(path) !== id);
    this.savePaths(next);
    return this.listWorkspaces();
  }

  private async getWorkspace(id: unknown): Promise<{ id: string; path: string }> {
    if (typeof id !== "string" || !/^[a-f0-9]{20}$/.test(id)) fail("local_agent_invalid_workspace");
    const entry = (await this.listWorkspaces()).find(item => item.id === id);
    if (!entry) fail("local_agent_workspace_not_found");
    if (!entry.available) fail("local_agent_workspace_unavailable");
    const canonical = await realpath(entry.path);
    if (relative(entry.path,canonical)!=="") fail("local_agent_workspace_unavailable");
    return { id: entry.id, path: canonical };
  }

  private resolveCandidate(root: string, value: unknown): string {
    if (typeof value !== "string" || value.length > 4096 || (/[\u0000-\u001f]/.test(value)) || isAbsolute(value) || win32.isAbsolute(value) ||
        value.includes(":") || (process.platform === "win32" && value.split(/[\\/]/).some(part=>part!=="." && part!==".." &&
          (/[. ]$/.test(part) || /^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(part)))))
      fail("local_agent_invalid_path");
    const candidate = resolve(root, value || ".");
    if (!isWithin(root, candidate)) fail("local_agent_path_outside_workspace");
    if (sensitivePath(root,candidate)) fail("local_agent_sensitive_path_blocked");
    return candidate;
  }

  private async resolveExisting(root: string, value: unknown): Promise<string> {
    const candidate = this.resolveCandidate(root, value);
    let canonical: string;
    try { canonical = await realpath(candidate); } catch { fail("local_agent_path_not_found"); }
    if (!isWithin(root, canonical)) fail("local_agent_path_outside_workspace");
    if (sensitivePath(root, canonical)) fail("local_agent_sensitive_path_blocked");
    if (relative(candidate,canonical)!=="") fail("local_agent_symlink_not_allowed");
    return canonical;
  }

  private async listDirectory(args: Record<string, unknown>): Promise<string> {
    const workspace = await this.getWorkspace(args.workspace_id);
    const directory = await this.resolveExisting(workspace.path, args.relative_path);
    const info = await stat(directory);
    if (!info.isDirectory()) fail("local_agent_not_directory");
    const output = [];
    let visited = 0;
    let truncated = false;
    for await (const entry of await opendir(directory)) {
      if (++visited > MAX_DIRECTORY_ENTRIES*4 || output.length===MAX_DIRECTORY_ENTRIES) {
        truncated = true;
        break;
      }
      if (sensitivePath(workspace.path,join(directory,entry.name))) continue;
      let size: number | null = null;
      if (!entry.isSymbolicLink()) {
        try {
          const itemInfo = await stat(join(directory, entry.name));
          if (itemInfo.isFile()) size = itemInfo.size;
        } catch { /* A concurrently removed entry is omitted from metadata. */ }
      }
      output.push({
        name: entry.name,
        type: entry.isDirectory() ? "directory" : entry.isFile() ? "file" : entry.isSymbolicLink() ? "symlink" : "other",
        size
      });
    }
    return JSON.stringify({
      workspace_id: workspace.id,
      relative_path: relative(workspace.path, directory) || ".",
      entries: output,
      truncated
    });
  }

  private async readTextFile(args: Record<string, unknown>): Promise<string> {
    const workspace = await this.getWorkspace(args.workspace_id);
    const filename = await this.resolveExisting(workspace.path, args.relative_path);
    const file = await open(filename,fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW ?? 0) | (fsConstants.O_NONBLOCK ?? 0));
    try {
      const info = await file.stat();
      if (!info.isFile()) fail("local_agent_not_file");
      if (info.size > MAX_FILE_BYTES) fail("local_agent_file_too_large");
      if (relative(filename,await this.resolveExisting(workspace.path,args.relative_path))!=="")
        fail("local_agent_symlink_not_allowed");
      const current = await lstat(filename);
      if (!current.isFile() || current.ino !== info.ino || current.dev !== info.dev || current.nlink > 1)
        fail("local_agent_symlink_not_allowed");
      const bytes = Buffer.alloc(info.size+1);
      let size = 0;
      while (size < bytes.length) {
        const {bytesRead} = await file.read(bytes,size,bytes.length-size,size);
        if (!bytesRead) break;
        size += bytesRead;
      }
      if (size > info.size) fail("local_agent_file_changed");
      try { return new TextDecoder("utf-8", {fatal:true}).decode(bytes.subarray(0,size)); }
      catch { fail("local_agent_binary_file"); }
    } finally { await file.close(); }
  }

  private async approve(request: LocalAgentApproval, signal: AbortSignal): Promise<void> {
    signal.throwIfAborted();
    let approved = false;
    try { approved = await this.requestApproval(request,signal); }
    catch { fail("local_agent_approval_failed"); }
    signal.throwIfAborted();
    if (!approved) fail("local_agent_approval_denied");
  }

  private async writeTextFile(
    toolCallId: string, args: Record<string, unknown>, signal: AbortSignal
  ): Promise<string> {
    const workspace = await this.getWorkspace(args.workspace_id);
    if (typeof args.content !== "string" || Buffer.byteLength(args.content, "utf8") > MAX_FILE_BYTES)
      fail("local_agent_file_too_large");
    if (typeof args.overwrite !== "boolean") fail("local_agent_invalid_arguments");
    const candidate = this.resolveCandidate(workspace.path, args.relative_path);
    if (candidate === workspace.path) fail("local_agent_invalid_path");
    const parent = await realpath(dirname(candidate)).catch(() => fail("local_agent_parent_not_found"));
    if (!isWithin(workspace.path, parent)) fail("local_agent_path_outside_workspace");
    if (relative(parent,dirname(candidate))!=="") fail("local_agent_symlink_not_allowed");
    const target = join(parent, basename(candidate));
    if (sensitivePath(workspace.path, target)) fail("local_agent_sensitive_path_blocked");
    let existing = false;
    let original: Awaited<ReturnType<typeof lstat>> | undefined;
    try {
      const info = await lstat(target);
      if (info.isSymbolicLink()) fail("local_agent_symlink_not_allowed");
      if (!info.isFile()) fail("local_agent_not_file");
      existing = true;
      original = info;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    if (existing && !args.overwrite) fail("local_agent_file_exists");
    const preview = args.content.slice(0, 2000) + (args.content.length > 2000 ? "\n[preview truncated]" : "");
    await this.approve({
      toolCallId, kind: "write_file", workspacePath: workspace.path,
      targetPath: target, byteLength: Buffer.byteLength(args.content, "utf8"),
      overwrite: existing, preview
    }, signal);
    const checkedWorkspace = await this.getWorkspace(workspace.id);
    const checkedParent = await this.resolveExisting(checkedWorkspace.path,relative(workspace.path,parent));
    if (relative(checkedParent,parent)!=="") fail("local_agent_symlink_not_allowed");
    const verifyTarget = async () => {
      await this.resolveExisting(checkedWorkspace.path,relative(workspace.path,parent));
      const current = await lstat(target).catch(error=>{
        if (error.code==="ENOENT") return undefined;
        throw error;
      });
      if (current?.isSymbolicLink() || (current && !current.isFile()) ||
          current?.ino!==original?.ino || current?.dev!==original?.dev ||
          current?.mtimeMs!==original?.mtimeMs || current?.size!==original?.size)
        fail("local_agent_file_changed");
      signal.throwIfAborted();
    };
    await verifyTarget();
    const temporary = join(parent, ".pic-" + randomUUID() + ".tmp");
    await writeFile(temporary, args.content, { encoding: "utf8", flag: "wx", mode: 0o600 });
    try {
      await verifyTarget();
      if (existing) {
        await rename(temporary, target);
      } else {
        await link(temporary,target);
        await unlink(temporary);
      }
    } catch (error) {
      await unlink(temporary).catch(() => undefined);
      if ((error as NodeJS.ErrnoException).code === "EEXIST") fail("local_agent_file_exists");
      if (signal.aborted) fail("cancelled");
      if ((error as {code?:string}).code==="local_agent_file_changed") throw error;
      fail("local_agent_file_write_failed");
    }
    return JSON.stringify({
      written: true, relative_path: relative(workspace.path, target),
      bytes_written: Buffer.byteLength(args.content, "utf8"), overwritten: existing
    });
  }

  private processEnvironment(): NodeJS.ProcessEnv {
    const allowed = /^(path|pathext|systemroot|windir|comspec|temp|tmp|lang|lc_all|number_of_processors|processor_architecture|systemdrive|userprofile|homedrive|homepath|appdata|localappdata|programdata|allusersprofile|programfiles(?:\(x86\))?|commonprogramfiles(?:\(x86\))?|psmodulepath)$/i;
    return Object.fromEntries(Object.entries(process.env).filter(([key])=>allowed.test(key)));
  }

  private terminateTree(child: ChildProcess): void {
    if (!child.pid) return;
    if (process.platform === "win32" && process.env.SystemRoot) {
      const terminator = spawn(join(process.env.SystemRoot,"System32","taskkill.exe"),["/PID",String(child.pid),"/T","/F"],
        {shell:false,windowsHide:true,stdio:"ignore",env:this.processEnvironment()});
      terminator.on("error",()=>child.kill());
      terminator.on("exit",code=>{if(code!==0)child.kill();});
      return;
    }
    if (process.platform !== "win32") {
      try { process.kill(-child.pid,"SIGKILL"); return; } catch { /* Fall back to the direct child. */ }
    }
    child.kill("SIGKILL");
  }

  private async executeChild(
    executable: string, args: string[], cwd: string, timeoutMs: number,
    controller: AbortController
  ): Promise<string> {
    controller.signal.throwIfAborted();
    const startedAt = Date.now();
    return new Promise((resolvePromise, rejectPromise) => {
      let stdout = "";
      let stderr = "";
      let outputBytes = 0;
      let truncated = false;
      let timedOut = false;
      let settled = false;
      let timer: NodeJS.Timeout | undefined;
      let hardDeadline: NodeJS.Timeout | undefined;
      let child: ChildProcess;
      try {
        child = spawn(executable, args, {
          cwd, shell:false, windowsHide:true, stdio:["ignore","pipe","pipe"],
          detached:process.platform!=="win32",env:this.processEnvironment()
        });
      } catch {
        rejectPromise(Object.assign(new Error("local_agent_process_start_failed"), { code: "local_agent_process_start_failed" }));
        return;
      }
      const append = (stream: "stdout" | "stderr", chunk: Buffer | string) => {
        const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
        const allowed = Math.max(0, MAX_OUTPUT_BYTES - outputBytes);
        const clipped = bytes.subarray(0, allowed);
        outputBytes += clipped.length;
        if (clipped.length < bytes.length) truncated = true;
        const value = clipped.toString("utf8");
        if (stream === "stdout") stdout += value; else stderr += value;
      };
      const cleanup = () => {
        if (timer) clearTimeout(timer);
        if (hardDeadline) clearTimeout(hardDeadline);
        controller.signal.removeEventListener("abort", onAbort);
      };
      const onAbort = () => {
        this.terminateTree(child);
        hardDeadline ??= setTimeout(()=>{
          child.stdout?.destroy();
          child.stderr?.destroy();
          finishError(controller.signal.aborted ? "cancelled" : "local_agent_process_timeout");
        },4000);
      };
      const finishError = (code: string) => {
        if (settled) return;
        settled = true;
        cleanup();
        rejectPromise(Object.assign(new Error(code), { code }));
      };
      child.stdout?.on("data", (chunk: Buffer) => append("stdout", chunk));
      child.stderr?.on("data", (chunk: Buffer) => append("stderr", chunk));
      child.once("error", () => finishError("local_agent_process_start_failed"));
      child.once("close", (exitCode, signal) => {
        if (settled) return;
        settled = true;
        cleanup();
        if (controller.signal.aborted) {
          rejectPromise(Object.assign(new Error("cancelled"), { code: "cancelled" }));
          return;
        }
        resolvePromise(JSON.stringify({
          exit_code: exitCode, signal, stdout, stderr, output_truncated: truncated,
          timed_out: timedOut, duration_ms: Date.now() - startedAt
        }));
      });
      controller.signal.addEventListener("abort", onAbort, { once: true });
      timer = setTimeout(() => { timedOut = true; onAbort(); }, timeoutMs);
      if (controller.signal.aborted) onAbort();
    });
  }

  private async executeProcess(
    toolCallId: string, args: Record<string, unknown>, controller: AbortController
  ): Promise<string> {
    const workspace = await this.getWorkspace(args.workspace_id);
    if (typeof args.executable !== "string" || !args.executable.trim() ||
        args.executable.length > 260 || /[\u0000-\u001f]/.test(args.executable)) fail("local_agent_invalid_executable");
    if (!Array.isArray(args.args) || args.args.length > 128 ||
        args.args.some(value => typeof value !== "string" || value.length > 8192 || value.includes("\0")))
      fail("local_agent_invalid_arguments");
    const cwd = await this.resolveExisting(workspace.path, args.working_directory);
    if (!(await stat(cwd)).isDirectory()) fail("local_agent_not_directory");
    const timeoutMs = args.timeout_ms;
    if (typeof timeoutMs !== "number" || !Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > MAX_PROCESS_TIMEOUT_MS)
      fail("local_agent_invalid_timeout");
    const commandArgs = args.args as string[];
    const requested = args.executable;
    const workspaceRelative = /[\\/]/.test(requested) && !isAbsolute(requested);
    const executablePath = async () => {
      if (!workspaceRelative) return requested;
      if (win32.isAbsolute(requested) || requested.includes(":")) fail("local_agent_invalid_executable");
      const candidate = resolve(cwd,requested);
      if (!isWithin(workspace.path,candidate)) fail("local_agent_path_outside_workspace");
      const canonical = await this.resolveExisting(workspace.path,relative(workspace.path,candidate));
      if (!(await stat(canonical)).isFile()) fail("local_agent_not_file");
      return canonical;
    };
    const executable = await executablePath();
    const commandPreview = previewArguments(executable,commandArgs);
    if (commandPreview.length > 3600) fail("local_agent_invalid_arguments");
    await this.approve({
      toolCallId, kind: "execute_process", workspacePath: workspace.path,
      commandPreview,cwd
    }, controller.signal);
    await this.getWorkspace(workspace.id);
    if (relative(cwd,await this.resolveExisting(workspace.path,args.working_directory))!=="" ||
        (workspaceRelative && relative(executable,await executablePath())!=="")) fail("local_agent_path_changed");
    return this.executeChild(executable,commandArgs,cwd,timeoutMs,controller);
  }

  private async executePowerShell(
    toolCallId: string, args: Record<string, unknown>, controller: AbortController
  ): Promise<string> {
    if (process.platform !== "win32") fail("local_agent_powershell_windows_only");
    const workspace = await this.getWorkspace(args.workspace_id);
    if (typeof args.script !== "string" || !args.script.trim() || args.script.length > 3600 || args.script.includes("\0"))
      fail("local_agent_invalid_script");
    const cwd = await this.resolveExisting(workspace.path, args.working_directory);
    if (!(await stat(cwd)).isDirectory()) fail("local_agent_not_directory");
    const timeoutMs = args.timeout_ms;
    if (typeof timeoutMs !== "number" || !Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > MAX_PROCESS_TIMEOUT_MS)
      fail("local_agent_invalid_timeout");
    const system = process.env.SystemRoot;
    if (!system || !isAbsolute(system)) fail("local_agent_invalid_executable");
    await this.approve({
      toolCallId, kind: "execute_powershell", workspacePath: workspace.path,
      commandPreview: args.script,cwd
    }, controller.signal);
    await this.getWorkspace(workspace.id);
    if (relative(cwd,await this.resolveExisting(workspace.path,args.working_directory))!=="") fail("local_agent_path_changed");
    return this.executeChild(
      join(system,"System32","WindowsPowerShell","v1.0","powershell.exe"), ["-NoLogo","-NoProfile","-NonInteractive","-EncodedCommand",Buffer.from(args.script,"utf16le").toString("base64")],
      cwd, timeoutMs, controller
    );
  }

  async invoke(toolCallId: unknown, name: unknown, input: unknown): Promise<LocalToolExecution> {
    if (typeof toolCallId !== "string" || !toolCallId.trim() || toolCallId.length > 200)
      fail("local_agent_invalid_tool_call");
    if (this.active.size >= MAX_RUNNING) fail("local_agent_busy");
    if (this.active.has(toolCallId)) fail("local_agent_tool_call_active");
    if (!isRecord(input)) fail("local_agent_invalid_arguments");
    if (typeof name !== "string" || !TOOL_DEFINITIONS.some(tool => tool.name === name))
      fail("local_agent_unknown_tool");
    const definition = TOOL_DEFINITIONS.find(tool=>tool.name===name)!;
    const required = definition.parameters.required as string[];
    if (Object.keys(input).length!==required.length || required.some(key=>!Object.hasOwn(input,key)))
      fail("local_agent_invalid_arguments");
    const controller = new AbortController();
    const active: ActiveExecution = { controller };
    this.active.set(toolCallId, active);
    try {
      let output: string;
      switch (name as LocalToolName) {
        case "pic_list_directory":
          output = await this.listDirectory(input);
          break;
        case "pic_read_file":
          output = await this.readTextFile(input);
          break;
        case "pic_write_file":
          output = await this.writeTextFile(toolCallId, input, controller.signal);
          break;
        case "pic_execute_process":
          output = await this.executeProcess(toolCallId, input, controller);
          break;
        case "pic_execute_powershell":
          output = await this.executePowerShell(toolCallId, input, controller);
          break;
      }
      return { toolCallId, toolName: name as LocalToolName, output };
    } finally {
      this.active.delete(toolCallId);
    }
  }

  cancel(toolCallId: unknown): boolean {
    if (typeof toolCallId !== "string") return false;
    const active = this.active.get(toolCallId);
    if (!active) return false;
    active.controller.abort();
    return true;
  }

  close(): void {
    for (const id of this.active.keys()) this.cancel(id);
  }
}
