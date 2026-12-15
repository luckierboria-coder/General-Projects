import { EventEmitter } from "node:events";
import type { Stream } from "node:stream";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import type { McpCallResult, McpToolDescriptor } from "@pic2/core";

export interface McpServerDefinition {
  id: string;
  name: string;
  command: string;
  args?: string[];
  cwd?: string;
  env?: Record<string, string>;
  trustLevel?: "untrusted" | "trusted";
  startupTimeoutMs?: number;
  toolTimeoutMs?: number;
}

export type McpServerState = "registered" | "starting" | "connected" | "stopping" | "stopped" | "error";

export interface McpServerStatus {
  id: string;
  name: string;
  state: McpServerState;
  trustLevel: "untrusted" | "trusted";
  pid?: number;
  lastError?: string;
  tools: number;
}

export interface McpHostOptions {
  /** Test-only escape hatch; production launch remains disabled until the Windows Process Broker exists. */
  unsafeDirectLaunchForTests?: boolean;
}

interface ManagedServer {
  definition: McpServerDefinition;
  state: McpServerState;
  client?: Client;
  transport?: StdioClientTransport;
  tools: McpToolDescriptor[];
  pid?: number;
  lastError?: string;
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs);
    })
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

function normalizeTool(serverId: string, serverTrust: "untrusted" | "trusted", tool: {
  name: string;
  description?: string | undefined;
  inputSchema: unknown;
  annotations?: {
    readOnlyHint?: boolean;
    destructiveHint?: boolean;
    idempotentHint?: boolean;
    openWorldHint?: boolean;
  } | undefined;
}): McpToolDescriptor {
  return {
    serverId,
    serverTrust,
    name: tool.name,
    ...(tool.description ? { description: tool.description } : {}),
    inputSchema: (tool.inputSchema ?? { type: "object", properties: {} }) as Record<string, unknown>,
    ...(tool.annotations ? {
      annotations: {
        readOnlyHint: tool.annotations.readOnlyHint === true,
        destructiveHint: tool.annotations.destructiveHint === true,
        idempotentHint: tool.annotations.idempotentHint === true,
        openWorldHint: tool.annotations.openWorldHint === true
      }
    } : {})
  };
}

export class McpHost extends EventEmitter {
  private readonly servers = new Map<string, ManagedServer>();

  constructor(private readonly options: McpHostOptions = {}) {
    super();
  }

  registerServer(definition: McpServerDefinition): void {
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(definition.id)) {
      throw new Error("MCP server id must contain only letters, numbers, underscore or hyphen");
    }
    if (!definition.command.trim()) throw new Error("MCP server command is required");
    const sensitiveEnvKey = Object.keys(definition.env ?? {}).find(key =>
      /(TOKEN|SECRET|PASSWORD|API[_-]?KEY|COOKIE|CREDENTIAL|AUTH)/i.test(key)
    );
    if (sensitiveEnvKey) {
      throw new Error(`Sensitive environment variable ${sensitiveEnvKey} is not supported yet; use OS-vault credential references when available.`);
    }
    if (this.servers.has(definition.id)) throw new Error(`MCP server already registered: ${definition.id}`);
    this.servers.set(definition.id, {
      definition: {
        ...definition,
        args: [...(definition.args ?? [])],
        env: { ...(definition.env ?? {}) },
        trustLevel: definition.trustLevel ?? "untrusted"
      },
      state: "registered",
      tools: []
    });
    this.emit("serverStatus", this.getServerStatus(definition.id));
  }

  async startServer(serverId: string): Promise<McpServerStatus> {
    const managed = this.requireServer(serverId);
    if (managed.state === "connected") return this.getServerStatus(serverId);
    if (!this.options.unsafeDirectLaunchForTests) {
      throw new Error("Direct MCP process spawning is disabled until the Windows AppContainer Process Broker is implemented. The direct-launch override is test-only.");
    }
    if (managed.client) await this.stopServer(serverId);

    managed.state = "starting";
    managed.lastError = undefined;
    this.emit("serverStatus", this.getServerStatus(serverId));

    const client = new Client(
      { name: "pic2-mcp-host", version: "0.1.0" },
      {
        listChanged: {
          tools: {
            onChanged: (error, tools) => {
              if (error) {
                managed.lastError = error.message;
                this.emit("serverLog", { serverId, level: "error", message: error.message });
                return;
              }
              managed.tools = (tools ?? []).map(tool => normalizeTool(serverId, managed.definition.trustLevel ?? "untrusted", tool));
              this.emit("toolsChanged", this.getToolCatalog());
            }
          }
        }
      }
    );

    const transport = new StdioClientTransport({
      command: managed.definition.command,
      args: managed.definition.args ?? [],
      cwd: managed.definition.cwd ?? process.cwd(),
      env: managed.definition.env ?? {},
      stderr: "pipe"
    });
    managed.client = client;
    managed.transport = transport;

    const stderr = transport.stderr as Stream | null;
    stderr?.on("data", (chunk: Buffer | string) => {
      const message = String(chunk).trim();
      if (message) this.emit("serverLog", { serverId, level: "stderr", message });
    });

    try {
      const startupTimeout = managed.definition.startupTimeoutMs ?? 10_000;
      await withTimeout(client.connect(transport), startupTimeout, `MCP server ${serverId} connect`);
      const response = await withTimeout(client.listTools(), startupTimeout, `MCP server ${serverId} tools/list`);
      managed.tools = response.tools.map(tool => normalizeTool(serverId, managed.definition.trustLevel ?? "untrusted", tool));
      managed.pid = transport.pid ?? undefined;
      managed.state = "connected";
      this.emit("serverStatus", this.getServerStatus(serverId));
      this.emit("toolsChanged", this.getToolCatalog());
      return this.getServerStatus(serverId);
    } catch (error) {
      managed.state = "error";
      managed.lastError = error instanceof Error ? error.message : String(error);
      this.emit("serverStatus", this.getServerStatus(serverId));
      await client.close().catch(() => undefined);
      managed.client = undefined;
      managed.transport = undefined;
      managed.pid = undefined;
      throw error;
    }
  }

  async stopServer(serverId: string): Promise<void> {
    const managed = this.requireServer(serverId);
    if (!managed.client) {
      managed.state = "stopped";
      managed.tools = [];
      this.emit("serverStatus", this.getServerStatus(serverId));
      return;
    }
    managed.state = "stopping";
    this.emit("serverStatus", this.getServerStatus(serverId));
    const client = managed.client;
    managed.client = undefined;
    managed.transport = undefined;
    await client.close();
    managed.pid = undefined;
    managed.tools = [];
    managed.state = "stopped";
    this.emit("serverStatus", this.getServerStatus(serverId));
    this.emit("toolsChanged", this.getToolCatalog());
  }

  async restartServer(serverId: string): Promise<McpServerStatus> {
    await this.stopServer(serverId);
    return this.startServer(serverId);
  }

  getToolCatalog(): McpToolDescriptor[] {
    return [...this.servers.values()]
      .filter(server => server.state === "connected")
      .flatMap(server => server.tools.map(tool => ({ ...tool })));
  }

  listServers(): McpServerStatus[] {
    return [...this.servers.keys()].map(id => this.getServerStatus(id));
  }

  getServerStatus(serverId: string): McpServerStatus {
    const server = this.requireServer(serverId);
    return {
      id: server.definition.id,
      name: server.definition.name,
      state: server.state,
      trustLevel: server.definition.trustLevel ?? "untrusted",
      ...(server.pid !== undefined ? { pid: server.pid } : {}),
      ...(server.lastError ? { lastError: server.lastError } : {}),
      tools: server.tools.length
    };
  }

  async callTool(
    serverId: string,
    toolName: string,
    args: Record<string, unknown>,
    options: { timeoutMs?: number; signal?: AbortSignal } = {}
  ): Promise<McpCallResult> {
    const managed = this.requireServer(serverId);
    if (managed.state !== "connected" || !managed.client) {
      throw new Error(`MCP server is not connected: ${serverId}`);
    }
    if (!managed.tools.some(tool => tool.name === toolName)) {
      throw new Error(`MCP tool not found: ${serverId}/${toolName}`);
    }
    const result = await managed.client.callTool(
      { name: toolName, arguments: args },
      { timeout: options.timeoutMs ?? managed.definition.toolTimeoutMs ?? 30_000, signal: options.signal }
    );
    return {
      content: result.content as unknown[],
      ...(result.structuredContent !== undefined ? { structuredContent: result.structuredContent } : {}),
      ...(result.isError !== undefined ? { isError: result.isError } : {})
    };
  }

  async dispose(): Promise<void> {
    await Promise.allSettled(this.listServers().map(server => this.stopServer(server.id)));
  }

  private requireServer(serverId: string): ManagedServer {
    const server = this.servers.get(serverId);
    if (!server) throw new Error(`Unknown MCP server: ${serverId}`);
    return server;
  }
}
