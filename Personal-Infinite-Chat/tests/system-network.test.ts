import assert from "node:assert/strict";
import { test } from "node:test";
import { installSystemNetworkFetch } from "../src/main/system-network.ts";

test("provider fetch is switched only after system proxy configuration", async () => {
  const originalFetch = globalThis.fetch;
  const order: string[] = [];
  const chromiumFetch = (async () => new Response("chromium transport")) as typeof fetch;
  try {
    await installSystemNetworkFetch(async () => { order.push("system-proxy"); }, chromiumFetch);
    assert.deepEqual(order, ["system-proxy"]);
    assert.equal(globalThis.fetch, chromiumFetch);
    const response = await globalThis.fetch("https://example.invalid");
    assert.equal(await response.text(), "chromium transport");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("failed proxy initialization does not replace the existing fetch", async () => {
  const originalFetch = globalThis.fetch;
  const chromiumFetch = (async () => new Response("unexpected")) as typeof fetch;
  await assert.rejects(
    installSystemNetworkFetch(async () => { throw new Error("proxy configuration failed"); }, chromiumFetch),
    /proxy configuration failed/
  );
  assert.equal(globalThis.fetch, originalFetch);
});
