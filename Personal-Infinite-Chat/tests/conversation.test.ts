import assert from "node:assert/strict";
import { test } from "node:test";
import { openDatabase, getOrCreateDefaultProfile, createLocalProfile, createProviderAccount } from "../src/main/database.ts";
import { ConversationService } from "../src/main/conversation-service.ts";

function fixture() {
  const db=openDatabase(":memory:");
  const local=getOrCreateDefaultProfile(db);
  const other=createLocalProfile(db,"Other user","other-profile");
  const provider=createProviderAccount(db,{localProfileId:local.id,provider:"chatgpt-plan",label:"Primary",status:"connected"});
  const otherProvider=createProviderAccount(db,{localProfileId:other.id,provider:"chatgpt-plan",label:"Other",status:"connected"});
  return {db,local,other,provider,otherProvider,service:new ConversationService(db,local.id),otherService:new ConversationService(db,other.id)};
}
async function expectCode(action:()=>unknown|Promise<unknown>,code:string) {
  await assert.rejects(action,error=>Boolean(error && typeof error==="object" && "code" in error && error.code===code));
}

test("conversation CRUD is profile-scoped and provider ownership is enforced",()=>{
  const f=fixture();
  try {
    assert.equal(f.service.providers().length,1);
    assert.equal(f.service.providers()[0].id,f.provider.id);
    assert.throws(()=>f.service.create(f.otherProvider.id),error=>(error as {code?:string}).code==="provider_account_not_found");
    const chat=f.service.create(f.provider.id);
    assert.equal(chat.conversation.providerAccountId,f.provider.id);
    assert.equal(chat.conversation.status,"active");
    assert.equal(f.service.list().length,1);
    assert.equal(f.otherService.list().length,0);
    assert.throws(()=>f.otherService.open(chat.conversation.id),error=>(error as {code?:string}).code==="conversation_not_found");
    const renamed=f.service.rename(chat.conversation.id,"Research notes");
    assert.equal(renamed.title,"Research notes");
    assert.throws(()=>f.service.rename(chat.conversation.id,"  "),error=>(error as {code?:string}).code==="invalid_conversation_title");
  } finally { f.db.close(); }
});

test("message sequencing, streaming drafts, updates and full-text indexing persist",()=>{
  const f=fixture();
  try {
    const chat=f.service.create(f.provider.id);
    const user=f.service.append(chat.conversation.id,"user","hello persistent world");
    const draft=f.service.append(chat.conversation.id,"assistant","","streaming","gpt-test");
    assert.equal(user.sequence,1);
    assert.equal(draft.sequence,2);
    const partial=f.service.updateAssistant(chat.conversation.id,draft.id,"partial response","streaming");
    assert.equal(partial.content,"partial response");
    const complete=f.service.updateAssistant(chat.conversation.id,draft.id,"complete response","complete");
    assert.equal(complete.status,"complete");
    const opened=f.service.open(chat.conversation.id);
    assert.deepEqual(opened.messages.map(m=>m.sequence),[1,2]);
    assert.equal(opened.conversation.messageCount,2);
    assert.equal(f.service.search("persistent")[0].id,user.id);
    assert.equal(f.otherService.search("persistent").length,0);
  } finally { f.db.close(); }
});

test("crash recovery marks pending streams interrupted without deleting source messages",()=>{
  const f=fixture();
  try {
    const chat=f.service.create(f.provider.id);
    const draft=f.service.append(chat.conversation.id,"assistant","","streaming");
    assert.equal(f.service.recoverInterrupted(),1);
    const restored=f.service.open(chat.conversation.id).messages[0];
    assert.equal(restored.id,draft.id);
    assert.equal(restored.status,"interrupted");
    assert.equal(f.service.recoverInterrupted(),0);
  } finally { f.db.close(); }
});

test("archive preserves complete history and blocks further writes",()=>{
  const f=fixture();
  try {
    const chat=f.service.create(f.provider.id);
    f.service.append(chat.conversation.id,"user","retain this history");
    const archived=f.service.archive(chat.conversation.id);
    assert.equal(archived.status,"archived");
    assert.equal(f.service.list().length,0);
    assert.equal(f.service.open(chat.conversation.id).messages.length,1);
    assert.throws(()=>f.service.append(chat.conversation.id,"user","no"),error=>(error as {code?:string}).code==="conversation_not_active");
    assert.equal(f.service.archive(chat.conversation.id).status,"archived");
  } finally { f.db.close(); }
});

test("disconnected provider cannot start a conversation",()=>{
  const f=fixture();
  try {
    f.db.prepare("UPDATE provider_accounts SET status='disconnected' WHERE id=?").run(f.provider.id);
    assert.throws(()=>f.service.create(f.provider.id),error=>(error as {code?:string}).code==="provider_account_disconnected");
  } finally { f.db.close(); }
});
