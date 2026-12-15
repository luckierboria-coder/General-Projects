import assert from "node:assert/strict";
import { test } from "node:test";
import type { ChatGPTClient } from "@siwc/local";
import { SignInBrowser } from "../src/main/sign-in-browser.ts";
import { AccountService, failure } from "../src/main/account-service.ts";
import { makeCredentialEncryption } from "../src/main/credential-encryption.ts";
import { TEST_PROMPT } from "../src/shared/api.ts";

function fixture() {
  let id = "a";
  let sharing = true;
  let calls = 0;
  let pending: (() => void) | undefined;
  let wait = false;
  const profile = () => ({ id, label: "Test " + id, status: "connected" as const, sharing, credentials: "synthetic-secret" });
  const client = {
    getSession: async () => ({ status: "connected", sharing, profileId: id, credentials: "synthetic-secret" }),
    listProfiles: async () => [profile()],
    selectProfile: async (next: string) => { id = next; return {}; },
    listModels: async () => [{ slug: "test-model", displayName: "Test", token: "secret" }],
    streamResponse: async (options: {input: string; model: string; signal: AbortSignal; onDelta: (s:string)=>void}) => {
      calls++;
      assert.equal(options.input, TEST_PROMPT);
      assert.equal(options.model, "test-model");
      options.onDelta("OK");
      if (wait) await new Promise<void>(resolve=>{pending=resolve;});
      if (options.signal.aborted) throw {code:"cancelled"};
      return {text:"OK"};
    }
  } as unknown as ChatGPTClient;
  return {service:new AccountService(client), calls:()=>calls, disable:()=>{sharing=false;}, wait:()=>{wait=true;}, release:()=>pending?.()};
}
test("public state omits extra credential properties", async()=>{
  const {service}=fixture();
  const result=await service.accounts();
  assert.equal(result.ok,true);
  assert.equal(JSON.stringify(result).includes("synthetic-secret"),false);
});
test("no request without catalog, wrong account or model; switching invalidates catalog",async()=>{
  const f=fixture();
  assert.deepEqual(await f.service.testResponse("a","test-model",()=>{}),{ok:false,code:"model_not_available"});
  const list=await f.service.models();
  assert.deepEqual(list,{ok:true,value:[{slug:"test-model",displayName:"Test"}]});
  assert.equal((await f.service.testResponse("b","test-model",()=>{})).ok,false);
  assert.equal((await f.service.testResponse("a","other",()=>{})).ok,false);
  assert.equal(f.calls(),0);
  assert.deepEqual(await f.service.testResponse("a","test-model",()=>{}),{ok:true,value:{text:"OK"}});
  await f.service.select("b");
  assert.equal((await f.service.testResponse("b","test-model",()=>{})).ok,false);
  assert.equal(f.calls(),1);
});
test("no model discovery if plan scope not granted",async()=>{
  const f=fixture(); f.disable();
  assert.deepEqual(await f.service.models(),{ok:false,code:"sharing_not_enabled"});
});
test("account switch cannot overlap response; cancellation is not success",async()=>{
  const f=fixture(); await f.service.models(); f.wait();
  const request=f.service.testResponse("a","test-model",()=>{});
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(await f.service.select("b"),{ok:false,code:"connection_busy"});
  f.service.cancelResponse(); f.release();
  assert.deepEqual(await request,{ok:false,code:"cancelled"});
});
test("credential adapter fails closed outside Windows or without OS encryption",()=>{
  const storage={isEncryptionAvailable:()=>false,encryptString:()=>{throw new Error("must not run");},decryptString:()=>{throw new Error("must not run");}};
  const adapter=makeCredentialEncryption(storage,"win32");
  assert.equal(adapter.isAvailable(),false);
  assert.throws(()=>adapter.encrypt("secret"),/storage_encryption_unavailable/);
  assert.throws(()=>adapter.decrypt(Buffer.from("secret")),/storage_encryption_unavailable/);
  assert.equal(makeCredentialEncryption({...storage,isEncryptionAvailable:()=>true},"linux").isAvailable(),false);
});
test("raw provider errors are not serialized",()=>{
  assert.deepEqual(failure({code:"network_error",message:"private secret",token:"secret"}),{ok:false,code:"network_error"});
  assert.deepEqual(failure(new Error("secret")),{ok:false,code:"operation_failed"});
});

test("browser launch failure keeps the official authorization available until the sign-in ends", async () => {
  const events: string[] = [];
  const copied: string[] = [];
  const authorization = "https://auth.openai.com/oauth/authorize?state=synthetic";
  const browser = new SignInBrowser(async () => { throw new Error("Default browser unavailable"); },
    url => copied.push(url),state => events.push(state));
  assert.throws(() => browser.copy(),{code:"sign_in_link_unavailable"});
  await browser.run(async () => {
    assert.throws(() => browser.copy(),{code:"sign_in_link_unavailable"});
    await browser.open(authorization);
    browser.copy();
  });
  assert.deepEqual(events,["preparing","opening","browser_unavailable","idle"]);
  assert.deepEqual(copied,[authorization]);
  assert.throws(() => browser.copy(),{code:"sign_in_link_unavailable"});
});

test("sign-in cancels the manual link and never hands off a foreign origin", async () => {
  const opened: string[] = [];
  const browser = new SignInBrowser(async url => {opened.push(url);},()=>assert.fail("Unexpected copy"),()=>{});
  await browser.run(async () => {
    await assert.rejects(browser.run(async () => {}),{code:"connection_busy"});
    await assert.rejects(browser.open("https://auth.openai.com.example.org/synthetic"),{code:"discovery_failed"});
    await assert.rejects(browser.open("https://synthetic@auth.openai.com/synthetic"),{code:"discovery_failed"});
    await browser.open("https://auth.openai.com/synthetic");
    browser.cancel();
    assert.throws(() => browser.copy(),{code:"sign_in_link_unavailable"});
    await assert.rejects(browser.open("https://auth.openai.com/synthetic"),{code:"cancelled"});
  });
  assert.deepEqual(opened,["https://auth.openai.com/synthetic"]);
});

test("sign-in reports preparation errors without creating a manual authorization link", async () => {
  const events: string[] = [];
  const browser = new SignInBrowser(async()=>assert.fail("Unexpected launch"),()=>assert.fail("Unexpected copy"),
    state=>events.push(state));
  await assert.rejects(browser.run(async()=>{throw {code:"discovery_failed"};}),{code:"discovery_failed"});
  assert.deepEqual(events,["preparing","idle"]);
  assert.deepEqual(failure({code:"discovery_failed",message:"raw provider details"}),{ok:false,code:"discovery_failed"});
  assert.throws(()=>browser.copy(),{code:"sign_in_link_unavailable"});
});


test("provider failures retain only safe HTTP diagnostics", () => {
  assert.deepEqual(failure({
    code: "api_error", status: 403, requestId: "req_123456",
    message: "private server body", token: "synthetic-secret"
  }), { ok: false, code: "api_error", status: 403, requestId: "req_123456" });
  assert.deepEqual(failure({
    code: "api_error", status: 700, requestId: "Bearer synthetic-secret"
  }), { ok: false, code: "api_error" });
});
