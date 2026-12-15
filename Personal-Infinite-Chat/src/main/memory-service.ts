import { randomUUID } from "node:crypto";
import type { MemoryEntry, MemoryKind, MemoryPreference, MemoryScope, MemorySource } from "../shared/api.js";
import type { PicDatabase } from "./database.js";
import type { MessageDto } from "./conversation-service.js";
import { features, lexicalTerms, similarity } from "./memory-ranking.ts";

const kinds: readonly MemoryKind[] = ["preference","project","conversation","decision","task","technical"];
const defaults: MemoryPreference = {extract:false,share:false,project:"",disabled:[]};
type Location = {id: string; accountId: string};
type MemoryRow = Omit<MemoryEntry,"sources"> & {scopeId: string|null; accountId: string};

function fail(code: string): never { throw Object.assign(new Error(code),{code}); }
const boundedId = (id: unknown): id is string => typeof id === "string" && id.length >= 1 && id.length <= 200;
const isKind = (kind: unknown): kind is MemoryKind => kinds.includes(kind as MemoryKind);

export class MemoryService {
  private readonly db: PicDatabase;
  private readonly profileId: string;
  constructor(db: PicDatabase, profileId: string) {
    this.db = db;
    this.profileId = profileId;
  }

  private location(id: unknown): Location {
    if (!boundedId(id)) fail("conversation_not_found");
    const row = this.db.prepare(`SELECT id,provider_account_id AS accountId FROM conversations
      WHERE id=? AND local_profile_id=? AND status!='deleted'`).get(id,this.profileId) as Location|undefined;
    if (!row?.accountId) fail("provider_account_not_found");
    return row;
  }

  private readPreferences(id: string): MemoryPreference {
    const value = this.db.prepare("SELECT value_json FROM settings WHERE local_profile_id=? AND key=?")
      .pluck().get(this.profileId,"memory:"+id);
    return typeof value === "string" ? JSON.parse(value) as MemoryPreference : defaults;
  }

  preferences(id: unknown): MemoryPreference {
    return this.readPreferences(this.location(id).id);
  }

  setPreferences(id: unknown, value: unknown): MemoryPreference {
    const location = this.location(id);
    if (!value || typeof value !== "object") fail("invalid_memory");
    const input = value as Partial<MemoryPreference>;
    if (typeof input.extract !== "boolean" || typeof input.share !== "boolean" || typeof input.project !== "string" ||
        input.project.length > 100 || !Array.isArray(input.disabled) || input.disabled.length > kinds.length ||
        !input.disabled.every(isKind)) fail("invalid_memory");
    const clean = {extract:input.extract,share:input.share,project:input.project.trim(),disabled:[...new Set(input.disabled)]};
    this.db.prepare(`INSERT INTO settings(local_profile_id,key,value_json,updated_at) VALUES(?,?,?,?)
      ON CONFLICT(local_profile_id,key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at`)
      .run(this.profileId,"memory:"+location.id,JSON.stringify(clean),new Date().toISOString());
    return clean;
  }

  search(id: unknown, query: unknown = "", since: unknown = "", activeOnly = false): MemoryEntry[] {
    const location = this.location(id);
    if (typeof query !== "string" || query.length > 500 || typeof since !== "string" ||
        (since && (since.length > 40 || !Number.isFinite(Date.parse(since))))) fail("invalid_memory");
    const prefs = this.readPreferences(location.id);
    const words = lexicalTerms(query).map(term=>JSON.stringify(term)).join(" OR ");
    const rows = this.db.prepare(`WITH matches AS (
        SELECT memory_id FROM memory_fts WHERE memory_fts MATCH ?
      )
      SELECT m.id,m.category AS kind,m.scope,m.scope_id AS scopeId,m.provider_account_id AS accountId,
        m.content,m.importance,m.state,m.updated_at AS updatedAt,m.superseded_by_id AS supersededBy,
        EXISTS(SELECT 1 FROM matches WHERE memory_id=m.id) AS matched
      FROM memory_items m
      WHERE m.local_profile_id=? AND m.provider_account_id=? AND m.updated_at>=?
        AND (m.scope='conversation' AND m.scope_id=? OR ? AND (m.scope='user' OR m.scope='project' AND m.scope_id=?))
        AND (?=0 OR m.state='active')
      ORDER BY matched DESC,m.updated_at DESC LIMIT 500`).all(words || '""',this.profileId,location.accountId,
        since ? new Date(since).toISOString() : "",location.id,Number(prefs.share),prefs.project,Number(activeOnly)) as (MemoryRow&{matched:number})[];
    const queryFeatures = features(query);
    const ranked = rows.flatMap(row=>{
      if (activeOnly && prefs.disabled.includes(row.kind)) return [];
      const semantic = query ? similarity(queryFeatures,features(row.content)) : 0;
      if (query && !row.matched && semantic < 0.15) return [];
      return [{row,score:semantic*5+row.matched*2+row.importance*0.2+Number(row.state==="active")*0.4}];
    }).sort((a,b)=>b.score-a.score||b.row.updatedAt.localeCompare(a.row.updatedAt)).slice(0,50);
    const sourceQuery = this.db.prepare(`SELECT m.id AS messageId,m.sequence,c.id AS conversationId
      FROM memory_sources s JOIN messages m ON m.id=s.message_id JOIN conversations c ON c.id=m.conversation_id
      LEFT JOIN settings pref ON pref.local_profile_id=c.local_profile_id AND pref.key='memory:'||c.id
      WHERE s.memory_item_id=? AND c.local_profile_id=? AND c.provider_account_id=? AND c.status!='deleted'
        AND (c.id=? OR json_extract(pref.value_json,'$.share')=1)
      ORDER BY m.sequence`);
    return ranked.flatMap(({row})=>{
      const sources = sourceQuery.all(row.id,this.profileId,location.accountId,location.id) as MemorySource[];
      if (!sources.length) return [];
      const {scopeId:_scopeId,accountId:_accountId,matched:_matched,...memory} = row;
      return [{...memory,sources}];
    });
  }

  context(id: string, question: string): string[] {
    return this.search(id,question.slice(0,500),"",true).slice(0,6).map(entry=>entry.content);
  }

  capture(id: unknown, messageId: unknown, kind: unknown, scope: unknown, importance: unknown): string {
    const location = this.location(id);
    if (!boundedId(messageId) || !isKind(kind) || (scope!=="user" && scope!=="project" && scope!=="conversation") ||
        (importance!==1 && importance!==2 && importance!==3)) fail("invalid_memory");
    const value = this.db.prepare(`SELECT content FROM messages
      WHERE id=? AND conversation_id=? AND status='complete' AND role!='tool'`).pluck().get(messageId,location.id);
    if (typeof value !== "string" || !value.trim()) fail("message_not_found");
    return this.insert(location,messageId,kind,scope,importance,value.trim().slice(0,4000),1);
  }

  extract(id: string, user: MessageDto): void {
    const location = this.location(id);
    const prefs = this.readPreferences(location.id);
    if (!prefs.extract) return;
    for (const line of user.content.split("\n").slice(0,32)) {
      const match = /^(?:remember|preference|decision|todo|parameter|project|记住|偏好|决定|待办|参数|项目)\s*[:：]\s*(.{3,4000})$/iu.exec(line.trim());
      if (!match) continue;
      const kind: MemoryKind = /^(preference|偏好)/iu.test(line) ? "preference" :
        /^(decision|决定)/iu.test(line) ? "decision" : /^(todo|待办)/iu.test(line) ? "task" :
        /^(parameter|参数)/iu.test(line) ? "technical" : /^(project|项目)/iu.test(line) ? "project" : "conversation";
      if (!prefs.disabled.includes(kind)) this.insert(location,user.id,kind,"conversation",2,match[1]!,0.85);
    }
  }

  private insert(location: Location, messageId: string, kind: MemoryKind, scope: MemoryScope,
    importance: number, content: string, confidence: number): string {
    const prefs = this.readPreferences(location.id);
    if (scope !== "conversation" && (!prefs.share || (scope === "project" && !prefs.project))) fail("invalid_memory_scope");
    const scopeId = scope === "conversation" ? location.id : scope === "project" ? prefs.project : null;
    const now = new Date().toISOString();
    return this.db.transaction(()=>{
      const previous = this.db.prepare(`SELECT id FROM memory_items WHERE local_profile_id=? AND provider_account_id=?
        AND scope=? AND scope_id IS ? AND category=? AND content=? AND state='active'`).pluck()
        .get(this.profileId,location.accountId,scope,scopeId,kind,content);
      const memoryId = typeof previous === "string" ? previous : randomUUID();
      if (!previous) this.db.prepare(`INSERT INTO memory_items
        (id,local_profile_id,provider_account_id,scope,scope_id,category,content,importance,confidence,created_at,updated_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(memoryId,this.profileId,location.accountId,scope,scopeId,kind,content,importance,confidence,now,now);
      this.db.prepare(`INSERT OR IGNORE INTO memory_sources(memory_item_id,message_id,created_at) VALUES(?,?,?)`)
        .run(memoryId,messageId,now);
      return memoryId;
    }).immediate();
  }

  private editable(id: unknown, memoryId: unknown): Location {
    const location = this.location(id);
    if (!boundedId(memoryId)) fail("invalid_memory");
    const prefs = this.readPreferences(location.id);
    const visible = this.db.prepare(`SELECT 1 FROM memory_items WHERE id=? AND local_profile_id=? AND provider_account_id=?
      AND (scope='conversation' AND scope_id=? OR ? AND (scope='user' OR scope='project' AND scope_id=?))`)
      .get(memoryId,this.profileId,location.accountId,location.id,Number(prefs.share),prefs.project);
    if (!visible) fail("invalid_memory");
    return location;
  }

  revise(id: unknown, memoryId: unknown, content: unknown): string {
    const location = this.editable(id,memoryId);
    if (typeof content !== "string" || !content.trim() || content.length>4000) fail("invalid_memory");
    const revision = randomUUID();
    const now = new Date().toISOString();
    return this.db.transaction(()=>{
      const added = this.db.prepare(`INSERT INTO memory_items
        (id,local_profile_id,provider_account_id,scope,scope_id,category,content,importance,confidence,created_at,updated_at)
        SELECT ?,local_profile_id,provider_account_id,scope,scope_id,category,?,importance,1,?,?
        FROM memory_items WHERE id=? AND local_profile_id=? AND provider_account_id=? AND state='active'`)
        .run(revision,content.trim(),now,now,memoryId,this.profileId,location.accountId);
      if (added.changes!==1) fail("invalid_memory");
      this.db.prepare(`INSERT INTO memory_sources(memory_item_id,message_id,evidence_kind,created_at)
        SELECT ?,message_id,evidence_kind,? FROM memory_sources WHERE memory_item_id=?`).run(revision,now,memoryId);
      this.db.prepare(`UPDATE memory_items SET state='superseded',superseded_by_id=?,updated_at=? WHERE id=?
        AND local_profile_id=? AND provider_account_id=?`).run(revision,now,memoryId,this.profileId,location.accountId);
      return revision;
    }).immediate();
  }

  delete(id: unknown, memoryId: unknown): void {
    const location = this.editable(id,memoryId);
    this.db.prepare("DELETE FROM memory_items WHERE id=? AND local_profile_id=? AND provider_account_id=?")
      .run(memoryId,this.profileId,location.accountId);
  }
}
