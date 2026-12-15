import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import {
  appendMessage,
  createConversation,
  createLocalProfile,
  createProviderAccount,
  getSchemaVersion,
  listMessages,
  LATEST_SCHEMA_VERSION,
  openDatabase,
  searchMessages,
  type PicDatabase
} from "../src/main/database.ts";

const databases: PicDatabase[] = [];
function memoryDatabase(): PicDatabase {
  const db = openDatabase(":memory:");
  databases.push(db);
  return db;
}

afterEach(() => {
  while (databases.length) databases.pop()?.close();
});

test("creates the initial schema and applies migrations idempotently across reopen", () => {
  const directory = mkdtempSync(join(tmpdir(), "pic-db-"));
  const filename = join(directory, "test.sqlite");
  try {
    const first = openDatabase(filename);
    assert.equal(getSchemaVersion(first), LATEST_SCHEMA_VERSION);
    const profile = createLocalProfile(first,"Existing user");
    const chat = createConversation(first,{localProfileId:profile.id,title:"Existing chat"});
    appendMessage(first,{conversationId:chat.id,role:"user",content:"legacy migration marker"});
    first.exec(`
      DROP TRIGGER memory_fts_insert;
      DROP TRIGGER memory_fts_update;
      DROP TRIGGER memory_fts_delete;
      DROP TABLE memory_fts;
      DROP INDEX idx_memory_account_scope;
      ALTER TABLE memory_items DROP COLUMN importance;
      ALTER TABLE memory_items DROP COLUMN provider_account_id;
      DELETE FROM schema_migrations WHERE version=2;
    `);
    assert.equal(getSchemaVersion(first),1);
    first.close();

    const reopened = openDatabase(filename);
    assert.equal(getSchemaVersion(reopened), LATEST_SCHEMA_VERSION);
    assert.ok(dbObjects(reopened).includes("messages_fts"));
    assert.ok(dbObjects(reopened).includes("memory_fts"));
    assert.equal(listMessages(reopened,chat.id)[0]?.content,"legacy migration marker");
    reopened.close();
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("stores multiple conversations independently and preserves message order", () => {
  const db = memoryDatabase();
  const profile = createLocalProfile(db, "Local user");
  const first = createConversation(db, { localProfileId: profile.id, title: "Project A" });
  const second = createConversation(db, { localProfileId: profile.id, title: "Project B" });
  appendMessage(db, { conversationId: first.id, role: "user", content: "First message" });
  appendMessage(db, { conversationId: first.id, role: "assistant", content: "First answer" });
  appendMessage(db, { conversationId: second.id, role: "user", content: "Separate conversation" });
  assert.deepEqual(listMessages(db, first.id).map((message) => message.sequence), [1, 2]);
  assert.deepEqual(listMessages(db, second.id).map((message) => message.sequence), [1]);
  assert.equal(listMessages(db, first.id)[1]?.content, "First answer");
});

test("prevents an account from being attached to another local profile", () => {
  const db = memoryDatabase();
  const owner = createLocalProfile(db, "Owner");
  const other = createLocalProfile(db, "Other");
  const account = createProviderAccount(db, {
    localProfileId: owner.id,
    provider: "chatgpt-plan",
    label: "My Plus account"
  });
  assert.throws(
    () => createConversation(db, { localProfileId: other.id, providerAccountId: account.id }),
    /does not belong/
  );
});

test("indexes message text and restricts search to the requesting local profile", () => {
  const db = memoryDatabase();
  const firstProfile = createLocalProfile(db, "Profile one");
  const secondProfile = createLocalProfile(db, "Profile two");
  const firstChat = createConversation(db, { localProfileId: firstProfile.id, title: "RimWorld" });
  const secondChat = createConversation(db, { localProfileId: secondProfile.id, title: "Other" });
  appendMessage(db, {
    conversationId: firstChat.id,
    role: "user",
    content: "The RimWorld project requires persistent memory retrieval."
  });
  appendMessage(db, {
    conversationId: secondChat.id,
    role: "user",
    content: "The RimWorld project requires persistent memory retrieval."
  });
  const results = searchMessages(db, firstProfile.id, "persistent memory");
  assert.equal(results.length, 1);
  assert.equal(results[0]?.conversation_title, "RimWorld");
});

test("provider account persistence contains no OAuth or API secret columns", () => {
  const db = memoryDatabase();
  const columns = db.prepare("PRAGMA table_info(provider_accounts)").all() as Array<{ name: string }>;
  const names = columns.map((column) => column.name);
  assert.ok(names.includes("provider_subject"));
  assert.ok(!names.some((name) => /token|secret|api_key|credential/i.test(name)));
});

function dbObjects(db: PicDatabase): string[] {
  return (db.prepare("SELECT name FROM sqlite_master WHERE type IN ('table', 'view')").all() as Array<{ name: string }>)
    .map((row) => row.name);
}
