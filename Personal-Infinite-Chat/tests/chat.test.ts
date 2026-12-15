import assert from "node:assert/strict";
import { test } from "node:test";
import { ContextEngine } from "../src/main/context-engine.ts";
import { ChatService } from "../src/main/chat-service.ts";
import { ConversationService } from "../src/main/conversation-service.ts";
import { createProviderAccount, getOrCreateDefaultProfile, openDatabase } from "../src/main/database.ts";
import type { ProviderAdapter, ProviderRequest } from "../src/main/provider-adapter.ts";

function fixture(streamChat: ProviderAdapter["streamChat"]) {
  const db = openDatabase(":memory:");
  const profile = getOrCreateDefaultProfile(db);
  const account = createProviderAccount(db,{localProfileId:profile.id,provider:"openai-api",label:"Test"});
  db.prepare("UPDATE provider_accounts SET status='connected' WHERE id=?").run(account.id);
  const conversations = new ConversationService(db,profile.id);
  const adapter: ProviderAdapter = {chatModels:async () => ({ok:true,value:[]}),streamChat};
  return {
    db, conversations,
    create: () => conversations.create(account.id).conversation.id,
    chat: new ChatService(conversations,{"openai-api":adapter,"chatgpt-plan":adapter},new ContextEngine(db,profile.id))
  };
}

test("a chat persists both sides, streams locally, and retries the last failed answer", async t => {
  let attempts = 0;
  let request: ProviderRequest | undefined;
  const f = fixture(async next => {
    request = next;
    next.onDelta("partial");
    return ++attempts === 1 ? {ok:false,code:"api_response_incomplete"} :
      {ok:true,value:{text:"partial answer",responseId:"response-test",usage:{inputTokens:10,outputTokens:2}}};
  });
  t.after(() => f.db.close());
  const id = f.create();
  assert.deepEqual(await f.chat.send(id,"test-model","prompt",false,()=>{}),{ok:false,code:"billing_consent_required"});
  assert.equal(f.conversations.open(id).messages.length,0);
  const statuses: string[] = [];
  const result = await f.chat.send(id,"test-model","prompt",true,update => {
    assert.equal(update.conversationId,id);
    for (const message of update.messages) {
      assert.deepEqual(f.conversations.open(id).messages.find(saved=>saved.id===message.id),message);
      statuses.push(message.status);
    }
  });
  assert.deepEqual(result,{ok:false,code:"api_response_incomplete"});
  assert.deepEqual(statuses,["complete","pending","streaming","failed"]);
  assert.equal(f.conversations.open(id).messages.at(-1)?.content,"partial");
  assert.deepEqual(await f.chat.send(id,"test-model",null,true,()=>{}),{ok:true,value:undefined});
  assert.deepEqual(request?.input,[{role:"user",content:"prompt"}]);
  assert.deepEqual(f.conversations.open(id).messages.map(message=>message.status),["complete","failed","complete"]);
  assert.equal(f.conversations.open(id).messages.at(-1)?.providerResponseId,"response-test");
  assert.deepEqual(await f.chat.send(id,"test-model",null,true,()=>{}),{ok:false,code:"retry_unavailable"});
});

test("parallel chats use separate history and cancellation signals", async t => {
  const requests: ProviderRequest[] = [];
  const gate = Promise.withResolvers<void>();
  const f = fixture(async request => {
    requests.push(request);
    request.onDelta("received");
    await gate.promise;
    if (request.signal.aborted) return {ok:false,code:"cancelled"};
    return {ok:true,value:{text:"received all"}};
  });
  t.after(() => f.db.close());
  const first = f.create();
  const second = f.create();
  const firstRun = f.chat.send(first,"model","A",true,()=>{});
  const secondRun = f.chat.send(second,"model","B",true,()=>{});
  assert.equal((await f.chat.send(first,"model","another",true,()=>{})).ok,false);
  f.chat.cancel(first);
  assert.equal(requests[0]?.signal.aborted,true);
  assert.equal(requests[1]?.signal.aborted,false);
  gate.resolve();
  assert.deepEqual(await firstRun,{ok:false,code:"cancelled"});
  assert.deepEqual(await secondRun,{ok:true,value:undefined});
  assert.deepEqual(requests.map(request=>request.input),[
    [{role:"user",content:"A"}],[{role:"user",content:"B"}]
  ]);
  assert.deepEqual(f.conversations.open(first).messages.at(-1)?.status,"interrupted");
  assert.deepEqual(f.conversations.open(first).messages.at(-1)?.content,"received");
  assert.deepEqual(f.conversations.open(second).messages.at(-1)?.status,"complete");
});
