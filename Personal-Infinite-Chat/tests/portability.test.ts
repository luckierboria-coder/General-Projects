import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkIntegrity, exportChats, importChats } from "../src/main/chat-portability.ts";
import { ConversationService } from "../src/main/conversation-service.ts";
import { createProviderAccount, getOrCreateDefaultProfile, openDatabase } from "../src/main/database.ts";

test("separate client databases keep history local; explicit backup import preserves history without account bindings", t => {
  const directory = mkdtempSync(join(tmpdir(),"pic-device-tests-"));
  const first = openDatabase(join(directory,"device-one.sqlite"));
  const second = openDatabase(join(directory,"device-two.sqlite"));
  t.after(() => { first.close(); second.close(); rmSync(directory,{recursive:true,force:true}); });
  function client(db: typeof first) {
    const profileId = getOrCreateDefaultProfile(db).id;
    const account = createProviderAccount(db,{id:"same-chatgpt-account",localProfileId:profileId,
      provider:"chatgpt-plan",label:"Shared identity"});
    db.prepare("UPDATE provider_accounts SET status='connected' WHERE id=?").run(account.id);
    return {profileId,account,service:new ConversationService(db,profileId)};
  }
  const a = client(first);
  const b = client(second);
  const id = a.service.create(a.account.id,"model","Important conversation").conversation.id;
  a.service.append(id,"user","isolateddevice");
  a.service.append(id,"assistant","partial","streaming");
  const trashId = a.service.create(a.account.id,null,"In trash").conversation.id;
  a.service.append(trashId,"user","removedfromsearch");
  a.service.trash(trashId);
  assert.equal(b.service.search("isolateddevice").length,0);
  assert.equal(a.service.search("removedfromsearch").length,0);
  assert.equal(a.service.list("deleted").length,1);
  const transfer = exportChats(first,a.service);
  assert.equal(transfer.includes(a.account.id),false);
  assert.equal(importChats(second,b.profileId,transfer),2);
  const [imported] = b.service.list("archived");
  assert.ok(imported);
  assert.notEqual(imported.id,id);
  assert.equal(imported.providerAccountId,null);
  assert.equal(b.service.open(imported.id).messages[1]?.status,"interrupted");
  assert.equal(b.service.search("isolateddevice").length,1);
  assert.equal(b.service.list("deleted").length,1);
  assert.equal(a.service.restore(trashId).status,"archived");
  assert.equal(a.service.search("removedfromsearch").length,1);
  checkIntegrity(first,a.profileId);
  checkIntegrity(second,b.profileId);
});

test("malformed multi-chat imports are atomic and concurrency settings are profile scoped", t => {
  const db = openDatabase(":memory:");
  t.after(()=>db.close());
  const profileId = getOrCreateDefaultProfile(db).id;
  const service = new ConversationService(db,profileId);
  const valid = {title:"Valid chat",createdAt:"2026-12-15T00:00:00.000Z",updatedAt:"2026-12-15T00:00:00.000Z",
    status:"active",model:null,messages:[]};
  assert.throws(()=>importChats(db,profileId,JSON.stringify({format:"pic-chat-backup",version:1,chats:[valid,{}]})),
    /invalid_chat_backup/);
  assert.equal(service.list("archived").length,0);
  assert.equal(service.concurrency(),8);
  assert.equal(service.setConcurrency(4),4);
  assert.equal(new ConversationService(db,profileId).concurrency(),4);
  assert.throws(()=>service.setConcurrency(99),/invalid_concurrency/);
});
