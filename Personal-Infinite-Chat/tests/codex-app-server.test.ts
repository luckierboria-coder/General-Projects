import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { tmpdir } from "node:os";
import { test } from "node:test";
import {
  CodexAppServerError,
  CodexAppServerProcess,
  createCodexAppServerArgs,
  createCodexChildEnvironment,
  isCodexAppServerExecutable
} from "../src/main/codex-app-server-process.ts";

class FakeChild extends EventEmitter {
  stdin = new PassThrough();
  stdout = new PassThrough();
  stderr = new PassThrough();
  pid = 123;
  constructor() {
    super();
    this.stdin.on("finish", () => this.emit("exit", 0, null));
  }
  kill(): boolean { this.emit("exit", 0, null); return true; }
}

function fakeServer(child: FakeChild) {
  child.stdin.on("data", chunk => {
    for (const line of String(chunk).split("\n").filter(Boolean)) {
      const request = JSON.parse(line) as { id?: string | number; method?: string };
      if (request.method === "initialize") {
        child.stdout.write(JSON.stringify({
          jsonrpc: "2.0", id: request.id,
          result: { codexHome: "C:\\Temp\\codex", platformFamily: "windows", platformOs: "windows", userAgent: "codex-test" }
        }) + "\n");
      } else if (request.method === "thread/start") {
        child.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: request.id, result: { thread: { id: "thread-test" } } }) + "\n");
      } else if (request.method === "turn/start") {
        child.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: request.id, result: { turn: { id: "turn-test" } } }) + "\n");
      }
    }
  });
}

test("Codex App Server args use the documented ChatGPT plan Responses provider", () => {
  const args = createCodexAppServerArgs("app-server");
  assert.deepEqual(args.slice(0, 2), ["--listen", "stdio://"]);
  assert.ok(args.includes('-c') && args.includes('model_provider="openai_chatgpt_plan"'));
  assert.ok(args.includes('model_providers.openai_chatgpt_plan.env_key="ACCESS_TOKEN"'));
  assert.ok(args.includes('model_providers.openai_chatgpt_plan.wire_api="responses"'));
  assert.ok(args.includes('model_providers.openai_chatgpt_plan.requires_openai_auth=false'));
  assert.ok(!args.some(value => value.includes("synthetic") || value.includes("token-value")));
  assert.deepEqual(createCodexAppServerArgs("codex-cli").slice(0, 3), ["app-server", "--listen", "stdio://"]);
});

test("child environment passes the token only as ACCESS_TOKEN and strips API-key fallbacks", () => {
  const env = createCodexChildEnvironment({
    PATH: "C:\\Windows\\System32",
    OPENAI_API_KEY: "must-not-inherit",
    CODEX_API_KEY: "must-not-inherit-either",
    OPENAI_BASE_URL: "https://untrusted.invalid",
    HTTPS_PROXY: "http://proxy.invalid:8080",
    SECRET_EXTRA: "must-not-inherit"
  }, "C:\\Temp\\pic-codex-home", "synthetic-access-token");
  assert.equal(env.ACCESS_TOKEN, "synthetic-access-token");
  assert.equal(env.CODEX_HOME, "C:\\Temp\\pic-codex-home");
  assert.equal(env.OPENAI_API_KEY, undefined);
  assert.equal(env.CODEX_API_KEY, undefined);
  assert.equal(env.OPENAI_BASE_URL, undefined);
  assert.equal(env.SECRET_EXTRA, undefined);
  assert.equal(env.HTTPS_PROXY, "http://proxy.invalid:8080");
});

test("Codex CLI and standalone App Server executable names are distinguished", () => {
  assert.equal(isCodexAppServerExecutable("C:\\Tools\\codex-app-server.exe"), "app-server");
  assert.equal(isCodexAppServerExecutable("C:\\Tools\\codex.exe"), "codex-cli");
});

test("JSON-RPC handshake, thread start, turn start and notifications work over stdio", async () => {
  const child = new FakeChild();
  fakeServer(child);
  const client = new CodexAppServerProcess(child as never, null);
  // Exercise the public protocol surface without launching a real model or network request.
  const initialized = client.request("initialize", {
    clientInfo: { name: "Personal Infinite Chat", title: "Personal Infinite Chat", version: "0.2.1" },
    capabilities: {}
  });
  const initResult = await initialized;
  assert.equal((initResult as { platformOs: string }).platformOs, "windows");
  client.notify("initialized");
  const threadId = await client.startThread({ cwd: tmpdir(), model: "gpt-6.2-sol" });
  assert.equal(threadId, "thread-test");
  const turn = await client.startTurn(threadId, "List the files in this workspace.");
  assert.equal((turn as { turn: { id: string } }).turn.id, "turn-test");

  const serverRequest = new Promise<{ id: string | number; method: string }>(resolve => {
    client.once("serverRequest", resolve);
  });
  child.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: "approval-1", method: "item/commandExecution/requestApproval", params: { command: "npm test" } }) + "\n");
  const approval = await serverRequest;
  assert.equal(approval.method, "item/commandExecution/requestApproval");
  client.respondToServerRequest(approval.id, { decision: "accept" });

  const notification = new Promise<{ method: string; params: unknown }>(resolve => {
    client.once("notification", resolve);
  });
  child.stdout.write(JSON.stringify({ jsonrpc: "2.0", method: "item/agentMessage/delta", params: { delta: "OK" } }) + "\n");
  assert.equal((await notification).method, "item/agentMessage/delta");
  await client.close();
});

test("RPC errors and request timeouts are surfaced without raw server messages", async () => {
  const child = new FakeChild();
  const client = new CodexAppServerProcess(child as never, null);
  const failed = client.request("missing/method", {}, 500);
  child.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: 1, error: { code: -32601, message: "secret-bearing raw message" } }) + "\n");
  await assert.rejects(failed, (error: unknown) =>
    error instanceof CodexAppServerError && error.code === "codex_app_server_rpc_error" && error.rpcCode === -32601 &&
    !error.message.includes("secret-bearing")
  );
  await assert.rejects(client.request("never/responds", {}, 20), (error: unknown) =>
    error instanceof CodexAppServerError && error.code === "codex_app_server_request_timeout"
  );
  await client.close();
});
