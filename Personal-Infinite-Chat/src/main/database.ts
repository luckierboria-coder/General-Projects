import Database from "better-sqlite3";
import { randomUUID } from "node:crypto";
import { dirname } from "node:path";
import { mkdirSync } from "node:fs";

export type PicDatabase = InstanceType<typeof Database>;
export type MessageRole = "user" | "assistant" | "developer" | "tool";
export type MessageStatus = "pending" | "streaming" | "complete" | "interrupted" | "failed";

export interface LocalProfile {
  id: string;
  display_name: string;
  created_at: string;
  updated_at: string;
}

export interface ProviderAccount {
  id: string;
  local_profile_id: string;
  provider: "chatgpt-plan" | "openai-api";
  label: string;
  provider_subject: string | null;
  status: "connected" | "disconnected" | "reauth_required";
  metadata_json: string;
  created_at: string;
  updated_at: string;
}

export interface Conversation {
  id: string;
  local_profile_id: string;
  provider_account_id: string | null;
  title: string;
  model: string | null;
  status: "active" | "archived" | "deleted";
  created_at: string;
  updated_at: string;
  last_message_at: string | null;
  metadata_json: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  sequence: number;
  role: MessageRole;
  content: string;
  status: MessageStatus;
  created_at: string;
  updated_at: string;
  model: string | null;
  token_estimate: number | null;
  provider_response_id: string | null;
  metadata_json: string;
}

export interface MessageSearchResult extends Message {
  conversation_title: string;
  rank: number;
}

const INITIAL_SCHEMA = `
CREATE TABLE local_profiles (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL CHECK(length(trim(display_name)) BETWEEN 1 AND 100),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE provider_accounts (
  id TEXT PRIMARY KEY,
  local_profile_id TEXT NOT NULL REFERENCES local_profiles(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK(provider IN ('chatgpt-plan', 'openai-api')),
  label TEXT NOT NULL CHECK(length(trim(label)) BETWEEN 1 AND 100),
  provider_subject TEXT,
  status TEXT NOT NULL CHECK(status IN ('connected', 'disconnected', 'reauth_required')),
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(local_profile_id, provider, provider_subject)
);

CREATE TABLE conversations (
  id TEXT PRIMARY KEY,
  local_profile_id TEXT NOT NULL REFERENCES local_profiles(id) ON DELETE RESTRICT,
  provider_account_id TEXT REFERENCES provider_accounts(id) ON DELETE SET NULL,
  title TEXT NOT NULL DEFAULT 'New chat',
  model TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'archived', 'deleted')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_message_at TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE RESTRICT,
  sequence INTEGER NOT NULL CHECK(sequence > 0),
  role TEXT NOT NULL CHECK(role IN ('user', 'assistant', 'developer', 'tool')),
  content TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'complete' CHECK(status IN ('pending', 'streaming', 'complete', 'interrupted', 'failed')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  model TEXT,
  token_estimate INTEGER CHECK(token_estimate IS NULL OR token_estimate >= 0),
  provider_response_id TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  UNIQUE(conversation_id, sequence)
);

CREATE TABLE conversation_summaries (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE RESTRICT,
  revision INTEGER NOT NULL CHECK(revision > 0),
  through_sequence INTEGER NOT NULL CHECK(through_sequence > 0),
  summary TEXT NOT NULL,
  source_digest TEXT NOT NULL,
  model TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(conversation_id, revision)
);

CREATE TABLE memory_items (
  id TEXT PRIMARY KEY,
  local_profile_id TEXT NOT NULL REFERENCES local_profiles(id) ON DELETE RESTRICT,
  scope TEXT NOT NULL CHECK(scope IN ('user', 'project', 'conversation')),
  scope_id TEXT,
  category TEXT NOT NULL,
  content TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'active' CHECK(state IN ('active', 'superseded', 'archived')),
  confidence REAL CHECK(confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
  superseded_by_id TEXT REFERENCES memory_items(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE memory_sources (
  memory_item_id TEXT NOT NULL REFERENCES memory_items(id) ON DELETE CASCADE,
  message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE RESTRICT,
  evidence_kind TEXT NOT NULL DEFAULT 'supports',
  created_at TEXT NOT NULL,
  PRIMARY KEY(memory_item_id, message_id)
);

CREATE TABLE settings (
  local_profile_id TEXT NOT NULL REFERENCES local_profiles(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY(local_profile_id, key)
);

CREATE INDEX idx_conversations_profile_updated
  ON conversations(local_profile_id, status, updated_at DESC);
CREATE INDEX idx_messages_conversation_sequence
  ON messages(conversation_id, sequence);
CREATE INDEX idx_memory_profile_state
  ON memory_items(local_profile_id, state, scope, category);
CREATE INDEX idx_memory_sources_message
  ON memory_sources(message_id);

CREATE VIRTUAL TABLE messages_fts USING fts5(
  message_id UNINDEXED,
  conversation_id UNINDEXED,
  local_profile_id UNINDEXED,
  content,
  tokenize='unicode61'
);

CREATE TRIGGER messages_fts_insert AFTER INSERT ON messages BEGIN
  INSERT INTO messages_fts(message_id, conversation_id, local_profile_id, content)
  SELECT new.id, new.conversation_id, c.local_profile_id, new.content
  FROM conversations c WHERE c.id = new.conversation_id;
END;

CREATE TRIGGER messages_fts_update AFTER UPDATE OF content, conversation_id ON messages BEGIN
  DELETE FROM messages_fts WHERE message_id = old.id;
  INSERT INTO messages_fts(message_id, conversation_id, local_profile_id, content)
  SELECT new.id, new.conversation_id, c.local_profile_id, new.content
  FROM conversations c WHERE c.id = new.conversation_id;
END;

CREATE TRIGGER messages_fts_delete AFTER DELETE ON messages BEGIN
  DELETE FROM messages_fts WHERE message_id = old.id;
END;
`;

const MIGRATIONS = [
  { version: 1, name: "initial-local-chat-schema", sql: INITIAL_SCHEMA },
  { version: 2, name: "scoped-memory-search", sql: `
    ALTER TABLE memory_items ADD COLUMN provider_account_id TEXT REFERENCES provider_accounts(id) ON DELETE SET NULL;
    ALTER TABLE memory_items ADD COLUMN importance INTEGER NOT NULL DEFAULT 2 CHECK(importance BETWEEN 1 AND 3);
    CREATE INDEX idx_memory_account_scope ON memory_items(local_profile_id,provider_account_id,state,scope,scope_id);
    CREATE VIRTUAL TABLE memory_fts USING fts5(memory_id UNINDEXED, content, tokenize='unicode61');
    INSERT INTO memory_fts(memory_id,content) SELECT id,content FROM memory_items;
    CREATE TRIGGER memory_fts_insert AFTER INSERT ON memory_items BEGIN
      INSERT INTO memory_fts(memory_id,content) VALUES (new.id,new.content);
    END;
    CREATE TRIGGER memory_fts_update AFTER UPDATE OF content ON memory_items BEGIN
      DELETE FROM memory_fts WHERE memory_id=old.id;
      INSERT INTO memory_fts(memory_id,content) VALUES (new.id,new.content);
    END;
    CREATE TRIGGER memory_fts_delete AFTER DELETE ON memory_items BEGIN
      DELETE FROM memory_fts WHERE memory_id=old.id;
    END;
  ` }
];
export const LATEST_SCHEMA_VERSION = MIGRATIONS.at(-1)!.version;

export function openDatabase(filename: string): PicDatabase {
  if (filename !== ":memory:") mkdirSync(dirname(filename), { recursive: true });

  const db = new Database(filename);
  db.pragma("foreign_keys = ON");
  db.pragma("journal_mode = WAL");
  db.pragma("synchronous = NORMAL");
  db.pragma("busy_timeout = 5000");
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const getVersion = db.prepare("SELECT COALESCE(MAX(version), 0) AS version FROM schema_migrations");
  for (const migration of MIGRATIONS) {
    const current = getVersion.get() as { version: number };
    if (current.version >= migration.version) continue;
    const apply = db.transaction(() => {
      db.exec(migration.sql);
      db.prepare("INSERT INTO schema_migrations(version, name, applied_at) VALUES (?, ?, ?)")
        .run(migration.version, migration.name, new Date().toISOString());
    });
    apply();
  }
  return db;
}

export function getSchemaVersion(db: PicDatabase): number {
  const row = db.prepare("SELECT COALESCE(MAX(version), 0) AS version FROM schema_migrations").get() as { version: number };
  return row.version;
}

export function getOrCreateDefaultProfile(db: PicDatabase): LocalProfile {
  const existing = db.prepare("SELECT * FROM local_profiles WHERE id = ?").get("local-default") as LocalProfile | undefined;
  return existing ?? createLocalProfile(db, "Local user", "local-default");
}

export function createLocalProfile(db: PicDatabase, displayName: string, id: string = randomUUID()): LocalProfile {
  const normalized = displayName.trim();
  if (!normalized || normalized.length > 100) throw new Error("Profile name must contain 1–100 characters.");
  const now = new Date().toISOString();
  db.prepare("INSERT INTO local_profiles(id, display_name, created_at, updated_at) VALUES (?, ?, ?, ?)")
    .run(id, normalized, now, now);
  return db.prepare("SELECT * FROM local_profiles WHERE id = ?").get(id) as LocalProfile;
}

export function createProviderAccount(
  db: PicDatabase,
  input: {
    localProfileId: string;
    provider: ProviderAccount["provider"];
    label: string;
    providerSubject?: string;
    status?: ProviderAccount["status"];
    metadata?: Record<string, unknown>;
    id?: string;
  }
): ProviderAccount {
  const label = input.label.trim();
  if (!label || label.length > 100) throw new Error("Account label must contain 1–100 characters.");
  const id = input.id ?? randomUUID();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO provider_accounts(
      id, local_profile_id, provider, label, provider_subject, status, metadata_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, input.localProfileId, input.provider, label, input.providerSubject ?? null,
    input.status ?? "disconnected", JSON.stringify(input.metadata ?? {}), now, now
  );
  return db.prepare("SELECT * FROM provider_accounts WHERE id = ?").get(id) as ProviderAccount;
}

export function createConversation(
  db: PicDatabase,
  input: {
    localProfileId: string;
    providerAccountId?: string | null;
    title?: string;
    model?: string | null;
    id?: string;
  }
): Conversation {
  const title = (input.title ?? "New chat").trim();
  if (!title || title.length > 200) throw new Error("Conversation title must contain 1–200 characters.");
  if (input.providerAccountId) {
    const account = db.prepare(
      "SELECT id FROM provider_accounts WHERE id = ? AND local_profile_id = ?"
    ).get(input.providerAccountId, input.localProfileId);
    if (!account) throw new Error("Provider account does not belong to this local profile.");
  }
  const id = input.id ?? randomUUID();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO conversations(
      id, local_profile_id, provider_account_id, title, model, status, created_at, updated_at, metadata_json
    ) VALUES (?, ?, ?, ?, ?, 'active', ?, ?, '{}')
  `).run(id, input.localProfileId, input.providerAccountId ?? null, title, input.model ?? null, now, now);
  return db.prepare("SELECT * FROM conversations WHERE id = ?").get(id) as Conversation;
}

export function appendMessage(
  db: PicDatabase,
  input: {
    conversationId: string;
    role: MessageRole;
    content: string;
    status?: MessageStatus;
    model?: string | null;
    tokenEstimate?: number | null;
    providerResponseId?: string | null;
    metadata?: Record<string, unknown>;
    id?: string;
  }
): Message {
  const conversation = db.prepare("SELECT id, status FROM conversations WHERE id = ?")
    .get(input.conversationId) as { id: string; status: Conversation["status"] } | undefined;
  if (!conversation || conversation.status !== "active") throw new Error("Conversation is unavailable.");
  if (!input.content.length) throw new Error("Message content cannot be empty.");

  const insert = db.transaction(() => {
    const row = db.prepare(
      "SELECT COALESCE(MAX(sequence), 0) + 1 AS next_sequence FROM messages WHERE conversation_id = ?"
    ).get(input.conversationId) as { next_sequence: number };
    const id = input.id ?? randomUUID();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO messages(
        id, conversation_id, sequence, role, content, status, created_at, updated_at,
        model, token_estimate, provider_response_id, metadata_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, input.conversationId, row.next_sequence, input.role, input.content, input.status ?? "complete",
      now, now, input.model ?? null, input.tokenEstimate ?? null, input.providerResponseId ?? null,
      JSON.stringify(input.metadata ?? {})
    );
    db.prepare("UPDATE conversations SET updated_at = ?, last_message_at = ? WHERE id = ?")
      .run(now, now, input.conversationId);
    return db.prepare("SELECT * FROM messages WHERE id = ?").get(id) as Message;
  });
  return insert.immediate();
}

export function listMessages(db: PicDatabase, conversationId: string): Message[] {
  return db.prepare("SELECT * FROM messages WHERE conversation_id = ? ORDER BY sequence ASC")
    .all(conversationId) as Message[];
}

export function searchMessages(
  db: PicDatabase,
  localProfileId: string,
  query: string,
  limit = 20
): MessageSearchResult[] {
  const terms = query.trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const match = terms.map((term) => '"' + term.replaceAll('"', '""') + '"').join(" AND ");
  const boundedLimit = Math.max(1, Math.min(100, Math.trunc(limit)));
  return db.prepare(`
    SELECT m.*, c.title AS conversation_title, bm25(messages_fts) AS rank
    FROM messages_fts
    JOIN messages m ON m.id = messages_fts.message_id
    JOIN conversations c ON c.id = m.conversation_id
    WHERE messages_fts MATCH ? AND c.local_profile_id = ?
    ORDER BY rank ASC, m.created_at DESC
    LIMIT ?
  `).all(match, localProfileId, boundedLimit) as MessageSearchResult[];
}
