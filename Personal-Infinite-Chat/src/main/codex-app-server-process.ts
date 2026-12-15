import { EventEmitter } from "node:events";
import { spawn } from "node:child_process";
import { createInterface, type Interface as ReadLineInterface } from "node:readline";
import { mkdir } from "node:fs/promises";
import { isAbsolute } from "node:path";
import type { Readable, Writable } from "node:stream";

export type CodexExecutableKind = "app-server" | "codex-cli";
export type JsonRpcId = string | number;

interface JsonRpcError {
  code: number;
  message: string;
  data?: unknown;
}

interface JsonRpcMessage {
  jsonrpc?: "2.0";
  id?: JsonRpcId;
  method?: string;
  params?: unknown;
  result?: unknown;
  error?: JsonRpcError;
}

interface CodexChildProcess extends EventEmitter {
  stdin: Writable;
  stdout: Readable;
  stderr: Readable;
  pid?: number;
  kill(signal?: NodeJS.Signals | number): boolean;
}

interface PendingRequest {
  resolve(value: unknown): void;
  reject(error: Error): void;
  timer: NodeJS.Timeout;
}

export interface CodexAppServerLaunchOptions {
  executablePath: string;
  executableKind: CodexExecutableKind;
  codexHome: string;
  accessToken: string;
  appVersion: string;
  startupTimeoutMs?: number;
}

export interface CodexThreadOptions {
  cwd: string;
  model: string;
  sandbox?: "read-only" | "workspace-write";
  approvalPolicy?: "untrusted" | "on-request";
}

export class CodexAppServerError extends Error {
  readonly code: string;
  readonly rpcCode?: number;

  constructor(code: string, rpcCode?: number) {
    super(code);
    this.name = "CodexAppServerError";
    this.code = code;
    this.rpcCode = rpcCode;
  }
}

const APP_NAME = "Personal Infinite Chat";
const PROVIDER_ID = "openai_chatgpt_plan";
const MAX_PROTOCOL_LINE_BYTES = 16 * 1024 * 1024;
const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;

function requireAbsolute(value: string, field: string): void {
  if (!isAbsolute(value)) throw new CodexAppServerError("invalid_" + field);
}

export function createCodexAppServerArgs(kind: CodexExecutableKind): string[] {
  const prefix = kind === "codex-cli" ? ["app-server"] : [];
  return [
    ...prefix,
    "--listen", "stdio://",
    "-c", `model_provider="${PROVIDER_ID}"`,
    "-c", `model_providers.${PROVIDER_ID}.name="ChatGPT plan"`,
    "-c", `model_providers.${PROVIDER_ID}.base_url="https://api.openai.com/v1"`,
    "-c", `model_providers.${PROVIDER_ID}.env_key="ACCESS_TOKEN"`,
    "-c", `model_providers.${PROVIDER_ID}.wire_api="responses"`,
    "-c", `model_providers.${PROVIDER_ID}.requires_openai_auth=false`,
    "-c", `model_providers.${PROVIDER_ID}.supports_websockets=false`
  ];
}

const CHILD_ENV_ALLOWLIST = new Set([
  "PATH", "PATHEXT", "SYSTEMROOT", "WINDIR", "COMSPEC", "TEMP", "TMP",
  "USERPROFILE", "HOME", "HOMEDRIVE", "HOMEPATH", "APPDATA", "LOCALAPPDATA",
  "XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_CACHE_HOME",
  "PROGRAMDATA", "PROGRAMFILES", "PROGRAMFILES(X86)", "NUMBER_OF_PROCESSORS",
  "PROCESSOR_ARCHITECTURE", "LANG", "LC_ALL", "HTTP_PROXY", "HTTPS_PROXY",
  "ALL_PROXY", "NO_PROXY"
]);

export function createCodexChildEnvironment(
  source: NodeJS.ProcessEnv,
  codexHome: string,
  accessToken: string
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(source)) {
    if (value !== undefined && CHILD_ENV_ALLOWLIST.has(key.toUpperCase())) env[key] = value;
  }
  // Never inherit Platform API credentials or a user's other Codex auth route.
  delete env.OPENAI_API_KEY;
  delete env.CODEX_API_KEY;
  delete env.OPENAI_BASE_URL;
  env.CODEX_HOME = codexHome;
  env.ACCESS_TOKEN = accessToken;
  return env;
}

export class CodexAppServerProcess extends EventEmitter {
  private readonly child: CodexChildProcess;
  private readonly lines: ReadLineInterface;
  private readonly pending = new Map<JsonRpcId, PendingRequest>();
  private nextId = 1;
  private closing = false;
  private exited = false;
  private resolveExit!: () => void;
  private readonly exitPromise = new Promise<void>(resolve => { this.resolveExit = resolve; });
  initializeResult: unknown;

  constructor(child: CodexChildProcess, initializeResult: unknown) {
    super();
    this.child = child;
    this.initializeResult = initializeResult;
    this.lines = createInterface({ input: child.stdout, crlfDelay: Infinity });

    this.lines.on("line", line => this.receiveLine(line));
    // Drain stderr so a noisy child cannot block. Never surface raw stderr:
    // provider diagnostics may contain request metadata or submitted content.
    child.stderr.on("data", () => undefined);
    child.once("error", () => this.failPending(new CodexAppServerError("codex_app_server_process_error")));
    child.once("exit", () => {
      this.exited = true;
      this.resolveExit();
      if (!this.closing) this.failPending(new CodexAppServerError("codex_app_server_exited"));
      this.emit("exit");
    });
  }

  static async start(options: CodexAppServerLaunchOptions): Promise<CodexAppServerProcess> {
    requireAbsolute(options.executablePath, "executable_path");
    requireAbsolute(options.codexHome, "codex_home");
    if (!options.accessToken || options.accessToken.length > 16_384) {
      throw new CodexAppServerError("invalid_access_token");
    }
    if (!/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(options.appVersion)) {
      throw new CodexAppServerError("invalid_app_version");
    }

    await mkdir(options.codexHome, { recursive: true });
    const child = spawn(options.executablePath, createCodexAppServerArgs(options.executableKind), {
      cwd: options.codexHome,
      env: createCodexChildEnvironment(process.env, options.codexHome, options.accessToken),
      shell: false,
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"]
    }) as unknown as CodexChildProcess;

    const startupTimeoutMs = options.startupTimeoutMs ?? 20_000;
    const client = new CodexAppServerProcess(child, null);
    try {
      const initialized = await client.request("initialize", {
        clientInfo: {
          // This must match the agent_name_hint used by PIC's SIWC registration.
          name: APP_NAME,
          title: APP_NAME,
          version: options.appVersion
        },
        capabilities: {}
      }, startupTimeoutMs);
      client.initializeResult = initialized;
      client.notify("initialized");
      return client;
    } catch (error) {
      await client.close();
      throw error;
    }
  }

  request(method: string, params?: unknown, timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS): Promise<unknown> {
    if (this.closing || this.exited) return Promise.reject(new CodexAppServerError("codex_app_server_unavailable"));
    if (!/^[a-zA-Z0-9/._-]{1,120}$/.test(method)) return Promise.reject(new CodexAppServerError("invalid_rpc_method"));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new CodexAppServerError("codex_app_server_request_timeout"));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.write({ jsonrpc: "2.0", id, method, ...(params === undefined ? {} : { params }) }, error => {
        if (!error) return;
        const pending = this.pending.get(id);
        if (!pending) return;
        clearTimeout(pending.timer);
        this.pending.delete(id);
        pending.reject(new CodexAppServerError("codex_app_server_write_failed"));
      });
    });
  }

  notify(method: string, params?: unknown): void {
    if (this.closing || this.exited) throw new CodexAppServerError("codex_app_server_unavailable");
    if (!/^[a-zA-Z0-9/._-]{1,120}$/.test(method)) throw new CodexAppServerError("invalid_rpc_method");
    this.write({ jsonrpc: "2.0", method, ...(params === undefined ? {} : { params }) });
  }

  respondToServerRequest(id: JsonRpcId, result: unknown): void {
    if (this.closing || this.exited) throw new CodexAppServerError("codex_app_server_unavailable");
    this.write({ jsonrpc: "2.0", id, result });
  }

  async startThread(options: CodexThreadOptions): Promise<string> {
    requireAbsolute(options.cwd, "workspace_path");
    if (!options.model || options.model.length > 200) throw new CodexAppServerError("invalid_model");
    const result = await this.request("thread/start", {
      cwd: options.cwd,
      model: options.model,
      modelProvider: PROVIDER_ID,
      sandbox: options.sandbox ?? "workspace-write",
      approvalPolicy: options.approvalPolicy ?? "on-request"
    });
    const threadId = (result as { thread?: { id?: unknown } } | null)?.thread?.id;
    if (typeof threadId !== "string" || !threadId) throw new CodexAppServerError("codex_app_server_invalid_thread_response");
    return threadId;
  }

  startTurn(threadId: string, text: string): Promise<unknown> {
    if (!threadId || threadId.length > 200 || typeof text !== "string" || !text.trim() || text.length > 2_000_000) {
      return Promise.reject(new CodexAppServerError("invalid_turn_input"));
    }
    return this.request("turn/start", {
      threadId,
      input: [{ type: "text", text }]
    }, 60_000);
  }

  private write(message: Record<string, unknown>, callback?: (error?: Error | null) => void): void {
    const line = JSON.stringify(message) + "\n";
    if (Buffer.byteLength(line, "utf8") > MAX_PROTOCOL_LINE_BYTES) {
      callback?.(new Error("protocol_message_too_large"));
      return;
    }
    try {
      this.child.stdin.write(line, "utf8", error => callback?.(error ?? null));
    } catch {
      callback?.(new Error("protocol_write_failed"));
    }
  }

  private receiveLine(line: string): void {
    if (Buffer.byteLength(line, "utf8") > MAX_PROTOCOL_LINE_BYTES) {
      this.failPending(new CodexAppServerError("codex_app_server_message_too_large"));
      void this.close();
      return;
    }
    let message: JsonRpcMessage;
    try {
      const parsed = JSON.parse(line) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return;
      message = parsed as JsonRpcMessage;
    } catch {
      this.emit("protocolError", new CodexAppServerError("codex_app_server_invalid_json"));
      return;
    }
    if (message.id !== undefined && typeof message.method === "string") {
      this.emit("serverRequest", { id: message.id, method: message.method, params: message.params });
      return;
    }
    if (message.id !== undefined) {
      const pending = this.pending.get(message.id);
      if (!pending) return;
      clearTimeout(pending.timer);
      this.pending.delete(message.id);
      if (message.error && typeof message.error.code === "number") {
        pending.reject(new CodexAppServerError("codex_app_server_rpc_error", message.error.code));
      } else {
        pending.resolve(message.result);
      }
      return;
    }
    if (typeof message.method === "string") this.emit("notification", { method: message.method, params: message.params });
  }

  private failPending(error: Error): void {
    for (const [id, pending] of this.pending) {
      clearTimeout(pending.timer);
      pending.reject(error);
      this.pending.delete(id);
    }
  }

  async close(): Promise<void> {
    if (this.closing) {
      await Promise.race([this.exitPromise, new Promise(resolve => setTimeout(resolve, 1_000))]);
      return;
    }
    this.closing = true;
    this.failPending(new CodexAppServerError("codex_app_server_closed"));
    this.lines.close();
    if (!this.exited) {
      try { this.child.stdin.end(); } catch { /* Process may already be gone. */ }
      await Promise.race([this.exitPromise, new Promise(resolve => setTimeout(resolve, 2_000))]);
      if (!this.exited) {
        try { this.child.kill(); } catch { /* Best-effort shutdown. */ }
        await Promise.race([this.exitPromise, new Promise(resolve => setTimeout(resolve, 1_000))]);
      }
    }
    this.removeAllListeners();
  }
}

export function isCodexAppServerExecutable(path: string): CodexExecutableKind {
  const executableName = path.split(/[\\\\/]/).pop()?.toLowerCase() ?? "";
  return executableName.startsWith("codex-app-server") ? "app-server" : "codex-cli";
}
