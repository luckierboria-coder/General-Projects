import assert from "node:assert/strict";
import { test } from "node:test";
import { ContextEngine } from "../src/main/context-engine.ts";
import { ConversationService } from "../src/main/conversation-service.ts";
import { createProviderAccount, getOrCreateDefaultProfile, openDatabase } from "../src/main/database.ts";
import { modelBudget, TokenBudget } from "../src/main/token-budget.ts";

test("model budgets use a BPE tokenizer and preserve reserved output", () => {
  const known = new TokenBudget(modelBudget("gpt-4o"));
  const unknown = new TokenBudget(modelBudget("new-model"));
  assert.equal(known.count("hello world"),2);
  assert.equal(known.count("こんにちは"),1);
  assert.ok(unknown.count("hello world") >= known.count("hello world"));
  assert.ok(unknown.capacity + unknown.model.output < unknown.model.window);
  assert.equal(unknown.model.estimated,true);
});

test("repeated compaction preserves raw long-chat history and retrieves old scoped facts", t => {
  const db = openDatabase(":memory:");
  t.after(()=>db.close());
  const profileId = getOrCreateDefaultProfile(db).id;
  const provider = createProviderAccount(db,{localProfileId:profileId,provider:"chatgpt-plan",label:"Test"});
  db.prepare("UPDATE provider_accounts SET status='connected' WHERE id=?").run(provider.id);
  const conversations = new ConversationService(db,profileId);
  const id = conversations.create(provider.id).conversation.id;
  const unrelated = conversations.create(provider.id).conversation.id;
  const fact = conversations.append(id,"user","The ALPINE-BEARING parameter must remain at 0.23 mm.");
  conversations.append(id,"assistant","I recorded the required tolerance.");
  conversations.append(unrelated,"user","ALPINE-BEARING private other chat.");
  const budget = {window:1800,output:250,encoding:"o200k" as const,estimated:false};
  let context = new ContextEngine(db,profileId,()=>budget);
  let revision = 0;
  for (let round=0;round<8;round++) {
    for (let turn=0;turn<10;turn++) {
      conversations.append(id,"user",`Give me the progress in round ${round}, turn ${turn}. `+"Focus on the local measurements. ".repeat(18));
      conversations.append(id,"assistant","Progress covers estimates, tested results, assumptions and open tasks. ".repeat(18));
    }
    const built = context.build(conversations.open(id),"model","What is the ALPINE-BEARING tolerance?");
    assert.ok(built.usage.inputTokens <= built.usage.inputLimit);
    assert.equal(built.input.at(-1)?.content,"What is the ALPINE-BEARING tolerance?");
    assert.ok(built.usage.summaryRevision > revision);
    if (round > 0) assert.ok(built.input.some(message=>message.content.includes("0.23 mm")));
    assert.ok(built.input.every(message=>!message.content.includes("private other chat")));
    revision = built.usage.summaryRevision;
    context = new ContextEngine(db,profileId,()=>budget);
  }
  assert.equal(conversations.open(id).messages.length,162);
  assert.equal(conversations.open(id).messages[0]?.content,fact.content);
  assert.equal(conversations.search("ALPINE").find(message=>message.id===fact.id)?.content,fact.content);
  const count = db.prepare("SELECT COUNT(*) FROM conversation_summaries WHERE conversation_id=?").pluck().get(id);
  assert.equal(count,revision);
  assert.throws(()=>context.build(conversations.open(id),"model","word ".repeat(4000)),{code:"chat_context_too_large"});
});
