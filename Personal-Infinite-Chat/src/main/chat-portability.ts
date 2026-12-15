import { randomUUID } from "node:crypto";
import type { ConversationMessage, ConversationSummary } from "../shared/api.js";
import type { ConversationService } from "./conversation-service.js";
import type { PicDatabase } from "./database.js";

export const MAX_BACKUP_BYTES = 128 * 1024 * 1024;
type SavedChat = Pick<ConversationSummary,"title"|"model"|"createdAt"|"updatedAt"|"status"> & {
  messages: Omit<ConversationMessage,"conversationId"|"id">[];
};

function fail(code: string): never { throw Object.assign(new Error(code), {code}); }
function isRecord(value: unknown): value is Record<string,unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
const date = (value: unknown): value is string =>
  typeof value === "string" && value.length <= 40 && Number.isFinite(Date.parse(value));
const optionalText = (value: unknown, max: number): value is string|null =>
  value === null || (typeof value === "string" && value.length <= max);

function parseMessage(value: unknown, index: number): SavedChat["messages"][number] {
  if (!isRecord(value) || value.sequence !== index+1 || typeof value.content !== "string" ||
      value.content.length > 2*1024*1024 ||
      (value.role !== "user" && value.role !== "assistant" && value.role !== "developer" && value.role !== "tool") ||
      (value.status !== "pending" && value.status !== "streaming" && value.status !== "complete" &&
        value.status !== "interrupted" && value.status !== "failed") ||
      !date(value.createdAt) || !date(value.updatedAt) || !optionalText(value.model,200) ||
      !optionalText(value.providerResponseId,512) ||
      (value.tokenEstimate !== null && (typeof value.tokenEstimate !== "number" ||
        !Number.isSafeInteger(value.tokenEstimate) || value.tokenEstimate < 0))) fail("invalid_chat_backup");
  const {sequence, role, content, status, createdAt, updatedAt, model, tokenEstimate, providerResponseId} = value;
  return {sequence,role,content,status,createdAt,updatedAt,model,tokenEstimate,providerResponseId};
}

function parseChat(value: unknown): SavedChat {
  if (!isRecord(value) || typeof value.title !== "string" || !value.title.trim() || value.title.length > 200 ||
      !optionalText(value.model,200) || !date(value.createdAt) || !date(value.updatedAt) ||
      (value.status !== "active" && value.status !== "archived" && value.status !== "deleted") ||
      !Array.isArray(value.messages)) fail("invalid_chat_backup");
  return {title:value.title,model:value.model,createdAt:value.createdAt,updatedAt:value.updatedAt,
    status:value.status,messages:value.messages.map(parseMessage)};
}

export function exportChats(db: PicDatabase, conversations: ConversationService, id?: unknown): string {
  const collect = db.transaction(() => {
    const selected = id === undefined
      ? [...conversations.list(),...conversations.list("archived"),...conversations.list("deleted")]
      : [conversations.open(id).conversation];
    return selected.map(({id,title,model,createdAt,updatedAt,status}): SavedChat => ({
      title,model,createdAt,updatedAt,status,
      messages: conversations.open(id,true).messages.map(({id:_id,conversationId:_chat,...message})=>message)
    }));
  });
  const json = JSON.stringify({format:"pic-chat-backup",version:1,chats:collect()});
  if (Buffer.byteLength(json) > MAX_BACKUP_BYTES) fail("chat_backup_too_large");
  return json;
}

export function importChats(db: PicDatabase, profileId: string, json: string): number {
  if (Buffer.byteLength(json) > MAX_BACKUP_BYTES) fail("chat_backup_too_large");
  let data: unknown;
  try { data = JSON.parse(json); } catch { fail("invalid_chat_backup"); }
  if (!isRecord(data) || data.format !== "pic-chat-backup" || data.version !== 1 || !Array.isArray(data.chats))
    fail("invalid_chat_backup");
  const chats = data.chats.map(parseChat);
  const addChat = db.prepare(`INSERT INTO conversations
    (id,local_profile_id,title,model,status,created_at,updated_at,last_message_at) VALUES (?,?,?,?,?,?,?,?)`);
  const addMessage = db.prepare(`INSERT INTO messages
    (id,conversation_id,sequence,role,content,status,created_at,updated_at,model,token_estimate,provider_response_id)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
  return db.transaction(() => {
    for (const chat of chats) {
      const id = randomUUID();
      addChat.run(id,profileId,chat.title,chat.model,chat.status === "deleted" ? "deleted" : "archived",
        chat.createdAt,chat.updatedAt,chat.messages.at(-1)?.createdAt ?? null);
      for (const message of chat.messages) {
        const status = message.status === "pending" || message.status === "streaming" ? "interrupted" : message.status;
        addMessage.run(randomUUID(),id,message.sequence,message.role,message.content,status,
          message.createdAt,message.updatedAt,message.model,message.tokenEstimate,message.providerResponseId);
      }
    }
    return chats.length;
  }).immediate();
}

export function checkIntegrity(db: PicDatabase, profileId: string): void {
  if (db.pragma("quick_check",{simple:true}) !== "ok" || (db.pragma("foreign_key_check") as unknown[]).length)
    fail("data_integrity_failed");
  const invalid = db.prepare(`SELECT 1 FROM conversations c
    LEFT JOIN provider_accounts p ON p.id=c.provider_account_id
    WHERE c.local_profile_id=? AND p.id IS NOT NULL AND p.local_profile_id!=c.local_profile_id
    LIMIT 1`).get(profileId);
  const gaps = db.prepare(`SELECT 1 FROM messages m JOIN conversations c ON c.id=m.conversation_id
    WHERE c.local_profile_id=? GROUP BY m.conversation_id HAVING MAX(m.sequence)!=COUNT(*) LIMIT 1`).get(profileId);
  if (invalid || gaps) fail("data_integrity_failed");
  db.prepare("INSERT INTO messages_fts(messages_fts) VALUES ('integrity-check')").run();
}
