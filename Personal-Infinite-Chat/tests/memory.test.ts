import assert from "node:assert/strict";
import { test } from "node:test";
import { ConversationService } from "../src/main/conversation-service.ts";
import { createProviderAccount, getOrCreateDefaultProfile, openDatabase } from "../src/main/database.ts";
import { MemoryService } from "../src/main/memory-service.ts";
import { ContextEngine } from "../src/main/context-engine.ts";

test("memory search, revision and removal retain source messages and enforce account and sharing rules", t=>{
  const db = openDatabase(":memory:");
  t.after(()=>db.close());
  const profileId = getOrCreateDefaultProfile(db).id;
  const conversations = new ConversationService(db,profileId);
  const memory = new MemoryService(db,profileId);
  function account(label: string) {
    const provider = createProviderAccount(db,{localProfileId:profileId,provider:"chatgpt-plan",label});
    db.prepare("UPDATE provider_accounts SET status='connected' WHERE id=?").run(provider.id);
    return provider.id;
  }
  const first = account("First");
  const source = conversations.create(first).conversation.id;
  const target = conversations.create(first).conversation.id;
  const unrelated = conversations.create(account("Other")).conversation.id;
  const disabled = conversations.create(first).conversation.id;
  const message = conversations.append(source,"user","Keep an encrypted backup copy every Friday.");
  const share = {extract:false,share:true,project:"tools",disabled:[]};
  for (const id of [source,target,unrelated]) memory.setPreferences(id,share);
  const original = memory.capture(source,message.id,"technical","project",3);
  assert.equal(memory.search(target,"backup")[0]?.id,original);
  assert.equal(memory.search(target,"restore")[0]?.id,original);
  assert.equal(memory.search(unrelated).length,0);
  assert.equal(memory.search(disabled).length,0);
  assert.equal(memory.search(target,"","2099-01-01").length,0);
  assert.throws(()=>memory.revise(unrelated,original,"wrong account"),/invalid_memory/);
  const revised = memory.revise(source,original,"Keep an encrypted restore point every week.");
  const entries = memory.search(target);
  assert.equal(entries.find(entry=>entry.id===original)?.supersededBy,revised);
  assert.equal(entries.find(entry=>entry.id===original)?.state,"superseded");
  assert.deepEqual(entries.find(entry=>entry.id===revised)?.sources,[{messageId:message.id,conversationId:source,sequence:1}]);

  const context = new ContextEngine(db,profileId,undefined,(id,question)=>memory.context(id,question));
  assert.ok(context.build(conversations.open(target),"test","Where is the backup?").input
    .some(input=>input.content.includes("restore point")));
  memory.setPreferences(target,{...share,disabled:["technical"]});
  assert.equal(memory.context(target,"backup").length,0);
  memory.setPreferences(target,share);
  memory.setPreferences(source,{...share,share:false});
  assert.equal(memory.context(target,"backup").length,0);
  memory.setPreferences(source,share);
  memory.delete(source,revised);
  assert.equal(memory.context(target,"backup").length,0);
  assert.equal(conversations.open(source).messages[0]?.id,message.id);
});

test("automatic extraction requires opt-in and records local provenance", t=>{
  const db = openDatabase(":memory:");
  t.after(()=>db.close());
  const profileId = getOrCreateDefaultProfile(db).id;
  const account = createProviderAccount(db,{localProfileId:profileId,provider:"chatgpt-plan",label:"Local"});
  db.prepare("UPDATE provider_accounts SET status='connected' WHERE id=?").run(account.id);
  const conversations = new ConversationService(db,profileId);
  const id = conversations.create(account.id).conversation.id;
  const memory = new MemoryService(db,profileId);
  const note = conversations.append(id,"user","普通对话\n决定：部署使用 Windows\n待办：验证安装包");
  memory.extract(id,note);
  assert.deepEqual(memory.search(id),[]);
  memory.setPreferences(id,{extract:true,share:false,project:"",disabled:["task"]});
  memory.extract(id,note);
  memory.extract(id,note);
  const saved = memory.search(id);
  assert.equal(saved.length,1);
  assert.equal(saved[0]?.kind,"decision");
  assert.equal(saved[0]?.sources[0]?.messageId,note.id);
});
