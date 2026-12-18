import Database from "better-sqlite3";
import { randomUUID } from "node:crypto";

export type MessageRole = "system" | "developer" | "user" | "assistant" | "tool";

export interface MessageRecord {
  id: string;
  profileId: string;
  conversationId: string;
  sequence: number;
  role: MessageRole;
  content: string;
  createdAt: string;
}

const schema = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS profiles (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS provider_connections (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL,
  provider_kind TEXT NOT NULL,
  label TEXT NOT NULL,
  credential_ref TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  FOREIGN KEY(profile_id) REFERENCES profiles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL,
  provider_connection_id TEXT,
  title TEXT NOT NULL,
  model_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(profile_id) REFERENCES profiles(id) ON DELETE CASCADE,
  FOREIGN KEY(provider_connection_id) REFERENCES provider_connections(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  sequence INTEGER NOT NULL,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(conversation_id, sequence),
  FOREIGN KEY(profile_id) REFERENCES profiles(id) ON DELETE CASCADE,
  FOREIGN KEY(conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_messages_profile_conversation_sequence
  ON messages(profile_id, conversation_id, sequence);

CREATE TABLE IF NOT EXISTS response_items (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  sequence INTEGER NOT NULL,
  item_type TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(conversation_id, sequence),
  FOREIGN KEY(profile_id) REFERENCES profiles(id) ON DELETE CASCADE,
  FOREIGN KEY(conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS tool_calls (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  call_id TEXT NOT NULL,
  server_id TEXT,
  tool_name TEXT NOT NULL,
  arguments_json TEXT NOT NULL,
  result_json TEXT,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY(profile_id) REFERENCES profiles(id) ON DELETE CASCADE,
  FOREIGN KEY(conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS mcp_servers (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL,
  name TEXT NOT NULL,
  config_json TEXT NOT NULL,
  trust_state TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(profile_id) REFERENCES profiles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS summaries (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  level INTEGER NOT NULL,
  from_sequence INTEGER NOT NULL,
  to_sequence INTEGER NOT NULL,
  content TEXT NOT NULL,
  version INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY(profile_id) REFERENCES profiles(id) ON DELETE CASCADE,
  FOREIGN KEY(conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS summary_sources (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL,
  summary_id TEXT NOT NULL,
  message_id TEXT NOT NULL,
  source_sequence INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY(profile_id) REFERENCES profiles(id) ON DELETE CASCADE,
  FOREIGN KEY(summary_id) REFERENCES summaries(id) ON DELETE CASCADE,
  FOREIGN KEY(message_id) REFERENCES messages(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS memories (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL,
  memory_type TEXT NOT NULL,
  content TEXT NOT NULL,
  source_ref TEXT,
  version INTEGER NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(profile_id) REFERENCES profiles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS memory_versions (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL,
  memory_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  content TEXT NOT NULL,
  source_ref TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(memory_id, version),
  FOREIGN KEY(profile_id) REFERENCES profiles(id) ON DELETE CASCADE,
  FOREIGN KEY(memory_id) REFERENCES memories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS memory_sources (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL,
  memory_id TEXT NOT NULL,
  source_type TEXT NOT NULL,
  source_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY(profile_id) REFERENCES profiles(id) ON DELETE CASCADE,
  FOREIGN KEY(memory_id) REFERENCES memories(id) ON DELETE CASCADE
);

CREATE VIRTUAL TABLE IF NOT EXISTS messages_fts
  USING fts5(content, content='messages', content_rowid='rowid');

CREATE TRIGGER IF NOT EXISTS messages_ai AFTER INSERT ON messages BEGIN
  INSERT INTO messages_fts(rowid, content) VALUES (new.rowid, new.content);
END;

CREATE TRIGGER IF NOT EXISTS messages_ad AFTER DELETE ON messages BEGIN
  INSERT INTO messages_fts(messages_fts, rowid, content) VALUES ('delete', old.rowid, old.content);
END;

CREATE TRIGGER IF NOT EXISTS messages_au AFTER UPDATE ON messages BEGIN
  INSERT INTO messages_fts(messages_fts, rowid, content) VALUES ('delete', old.rowid, old.content);
  INSERT INTO messages_fts(rowid, content) VALUES (new.rowid, new.content);
END;
`;

export class Pic2Database {
  private readonly db: Database.Database;

  constructor(path = ":memory:") {
    this.db = new Database(path);
    this.db.pragma("foreign_keys = ON");
    if (path !== ":memory:") this.db.pragma("journal_mode = WAL");
    this.db.exec(schema);
  }

  createProfile(displayName: string, id = randomUUID()): string {
    this.db.prepare(
      "INSERT INTO profiles (id, display_name, created_at) VALUES (?, ?, ?)"
    ).run(id, displayName, new Date().toISOString());
    return id;
  }

  createProviderConnection(
    profileId: string,
    providerKind: string,
    label: string,
    credentialRef: string,
    id = randomUUID()
  ): string {
    this.assertProfile(profileId);
    this.db.prepare(
      "INSERT INTO provider_connections (id, profile_id, provider_kind, label, credential_ref, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(id, profileId, providerKind, label, credentialRef, new Date().toISOString());
    return id;
  }

  createConversation(
    profileId: string,
    title: string,
    modelId: string,
    providerConnectionId?: string,
    id = randomUUID()
  ): string {
    this.assertProfile(profileId);
    if (providerConnectionId) {
      const connection = this.db.prepare(
        "SELECT id FROM provider_connections WHERE id = ? AND profile_id = ?"
      ).get(providerConnectionId, profileId);
      if (!connection) throw new Error("Provider connection does not belong to this profile");
    }
    const now = new Date().toISOString();
    this.db.prepare(
      "INSERT INTO conversations (id, profile_id, provider_connection_id, title, model_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).run(id, profileId, providerConnectionId ?? null, title, modelId, now, now);
    return id;
  }

  appendMessage(profileId: string, conversationId: string, role: MessageRole, content: string): MessageRecord {
    const conversation = this.db.prepare(
      "SELECT id FROM conversations WHERE id = ? AND profile_id = ?"
    ).get(conversationId, profileId);
    if (!conversation) throw new Error("Conversation does not belong to this profile");

    const sequenceRow = this.db.prepare(
      "SELECT COALESCE(MAX(sequence), 0) + 1 AS next_sequence FROM messages WHERE profile_id = ? AND conversation_id = ?"
    ).get(profileId, conversationId) as { next_sequence: number };
    const record: MessageRecord = {
      id: randomUUID(),
      profileId,
      conversationId,
      sequence: sequenceRow.next_sequence,
      role,
      content,
      createdAt: new Date().toISOString()
    };
    this.db.prepare(
      "INSERT INTO messages (id, profile_id, conversation_id, sequence, role, content, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).run(record.id, record.profileId, record.conversationId, record.sequence, record.role, record.content, record.createdAt);
    this.db.prepare("UPDATE conversations SET updated_at = ? WHERE id = ? AND profile_id = ?")
      .run(record.createdAt, conversationId, profileId);
    return record;
  }

  getMessages(profileId: string, conversationId: string): MessageRecord[] {
    return this.db.prepare(
      "SELECT id, profile_id AS profileId, conversation_id AS conversationId, sequence, role, content, created_at AS createdAt FROM messages WHERE profile_id = ? AND conversation_id = ? ORDER BY sequence"
    ).all(profileId, conversationId) as MessageRecord[];
  }

  searchMessages(profileId: string, query: string): MessageRecord[] {
    return this.db.prepare(
      `SELECT m.id, m.profile_id AS profileId, m.conversation_id AS conversationId,
              m.sequence, m.role, m.content, m.created_at AS createdAt
       FROM messages_fts
       JOIN messages m ON m.rowid = messages_fts.rowid
       WHERE messages_fts MATCH ? AND m.profile_id = ?
       ORDER BY rank LIMIT 100`
    ).all(query, profileId) as MessageRecord[];
  }

  close(): void {
    this.db.close();
  }

  private assertProfile(profileId: string): void {
    const profile = this.db.prepare("SELECT id FROM profiles WHERE id = ?").get(profileId);
    if (!profile) throw new Error("Unknown profile");
  }
}
