import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { CodexAppServerProcess, isCodexAppServerExecutable } from "../src/main/codex-app-server-process.ts";

const executablePath = process.env.CODEX_APP_SERVER_PATH;
if (!executablePath) throw new Error("Set CODEX_APP_SERVER_PATH to the pinned Codex App Server executable.");
const codexHome = await mkdtemp(join(tmpdir(), "pic-codex-app-server-probe-"));
let server;
try {
  server = await CodexAppServerProcess.start({
    executablePath: resolve(executablePath),
    executableKind: isCodexAppServerExecutable(executablePath),
    codexHome,
    // Synthetic credential: the probe performs only JSON-RPC initialization and never sends inference.
    accessToken: "pic-ci-synthetic-token-not-valid",
    appVersion: "0.2.1",
    startupTimeoutMs: 30_000
  });
  const result = server.initializeResult as { platformOs?: string; platformFamily?: string; userAgent?: string };
  if (!result || typeof result.platformOs !== "string" || typeof result.userAgent !== "string") {
    throw new Error("Codex App Server returned an invalid initialize response.");
  }
  console.log("Codex App Server JSON-RPC initialize passed:", result.platformOs, result.platformFamily ?? "unknown");
} finally {
  await server?.close();
  await rm(codexHome, { recursive: true, force: true });
}
