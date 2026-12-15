import { randomUUID } from "node:crypto";
import type { PicDatabase, MessageRole, MessageStatus } from "./database.js";

export interface ProviderOption {
  id:string; provider:"chatgpt-plan"|"openai-api"; label:string;
  status:"connected"|"disconnected"|"reauth_required";
}
export interface ConversationSummary {
  id:string; title:string; providerAccountId:string|null;
  provider:"chatgpt-plan"|"openai-api"|null; providerLabel:string|null; providerStatus:string|null;
  model:string|null; status:"active"|"archived"|"deleted"; createdAt:string; updatedAt:string;
  lastMessageAt:string|null; messageCount:number; lastMessage:string;
}
export interface MessageDto {
  id:string; conversationId:string; sequence:number; role:MessageRole; content:string;
  status:MessageStatus; createdAt:string; updatedAt:string; model:string|null;
  tokenEstimate:number|null; providerResponseId:string|null;
}
export interface ConversationDetail { conversation:ConversationSummary; messages:MessageDto[]; hasOlder?:boolean }
export interface SearchHit extends MessageDto { conversationTitle:string; rank:number }

function fail(code:string):never { throw Object.assign(new Error(code),{code}); }
function validId(value:unknown):value is string { return typeof value==="string" && value.length>0 && value.length<=200; }
function mapSummary(row:Record<string,unknown>):ConversationSummary {
  return {
    id:String(row.id),title:String(row.title),providerAccountId:row.provider_account_id as string|null,
    provider:row.provider as ConversationSummary["provider"],providerLabel:row.provider_label as string|null,
    providerStatus:row.provider_status as string|null,model:row.model as string|null,
    status:row.status as ConversationSummary["status"],createdAt:String(row.created_at),
    updatedAt:String(row.updated_at),lastMessageAt:row.last_message_at as string|null,
    messageCount:Number(row.message_count ?? 0),lastMessage:String(row.last_message ?? "")
  };
}
function mapMessage(row:Record<string,unknown>):MessageDto {
  return {
    id:String(row.id),conversationId:String(row.conversation_id),sequence:Number(row.sequence),
    role:row.role as MessageRole,content:String(row.content),status:row.status as MessageStatus,
    createdAt:String(row.created_at),updatedAt:String(row.updated_at),model:row.model as string|null,
    tokenEstimate:row.token_estimate as number|null,providerResponseId:row.provider_response_id as string|null
  };
}
const SUMMARY_SQL=`
  SELECT c.*, p.provider, p.label AS provider_label, p.status AS provider_status,
    (SELECT COUNT(*) FROM messages m WHERE m.conversation_id=c.id) AS message_count,
    (SELECT substr(content,1,200) FROM messages m WHERE m.conversation_id=c.id ORDER BY sequence DESC LIMIT 1) AS last_message
  FROM conversations c LEFT JOIN provider_accounts p ON p.id=c.provider_account_id AND p.local_profile_id=c.local_profile_id
  WHERE c.local_profile_id=? AND c.id=?
`;

export class ConversationService {
  private readonly db:PicDatabase;
  private readonly localProfileId:string;
  constructor(db:PicDatabase,localProfileId:string) { this.db=db;this.localProfileId=localProfileId; }

  providers():ProviderOption[] {
    return this.db.prepare(`SELECT id,provider,label,status FROM provider_accounts
      WHERE local_profile_id=? AND provider='chatgpt-plan' ORDER BY provider,label`).all(this.localProfileId) as ProviderOption[];
  }

  list(status: unknown = "active"):ConversationSummary[] {
    if (status !== "active" && status !== "archived" && status !== "deleted") fail("invalid_conversation_status");
    const rows=this.db.prepare(`
      SELECT c.*,p.provider,p.label AS provider_label,p.status AS provider_status,
        (SELECT COUNT(*) FROM messages m WHERE m.conversation_id=c.id) AS message_count,
        (SELECT substr(content,1,200) FROM messages m WHERE m.conversation_id=c.id ORDER BY sequence DESC LIMIT 1) AS last_message
      FROM conversations c LEFT JOIN provider_accounts p ON p.id=c.provider_account_id AND p.local_profile_id=c.local_profile_id
      WHERE c.local_profile_id=? AND c.status=?
      ORDER BY COALESCE(c.last_message_at,c.updated_at) DESC,c.created_at DESC
    `).all(this.localProfileId,status) as Record<string,unknown>[];
    return rows.map(mapSummary);
  }

  summary(id: unknown, includeTrash = false): ConversationSummary {
    if (!validId(id)) fail("conversation_not_found");
    const row = this.db.prepare(SUMMARY_SQL).get(this.localProfileId,id) as Record<string,unknown>|undefined;
    if (!row || (row.status==="deleted" && !includeTrash)) fail("conversation_not_found");
    return mapSummary(row);
  }

  open(id:unknown, includeTrash = false):ConversationDetail {
    const conversation = this.summary(id,includeTrash);
    const messages=this.db.prepare(`SELECT id,conversation_id,sequence,role,content,status,created_at,updated_at,
      model,token_estimate,provider_response_id FROM messages WHERE conversation_id=? ORDER BY sequence`)
      .all(conversation.id) as Record<string,unknown>[];
    return {conversation,messages:messages.map(mapMessage)};
  }

  page(id: unknown, before: unknown = Number.MAX_SAFE_INTEGER, size = 100): ConversationDetail {
    if (typeof before !== "number" || !Number.isSafeInteger(before) || before < 1) fail("invalid_message_page");
    const conversation = this.summary(id);
    const rows = this.db.prepare(`SELECT id,conversation_id,sequence,role,content,status,created_at,updated_at,
      model,token_estimate,provider_response_id FROM messages
      WHERE conversation_id=? AND sequence<? ORDER BY sequence DESC LIMIT ?`)
      .all(conversation.id,before,size+1) as Record<string,unknown>[];
    const hasOlder = rows.length > size;
    if (hasOlder) rows.pop();
    return {conversation,messages:rows.reverse().map(mapMessage),hasOlder};
  }

  generation(id: unknown): ConversationDetail {
    const page = this.page(id,undefined,160);
    if (!page.hasOlder || page.messages.some(message=>message.role==="user")) return page;
    const user = this.db.prepare(`SELECT * FROM messages WHERE conversation_id=? AND role='user'
      AND status='complete' ORDER BY sequence DESC LIMIT 1`).get(page.conversation.id) as Record<string,unknown>|undefined;
    if (user) page.messages.unshift(mapMessage(user));
    return page;
  }

  create(providerAccountId:unknown,model?:unknown,title?:unknown):ConversationDetail {
    if(!validId(providerAccountId))fail("provider_account_not_found");
    const provider=this.db.prepare(`SELECT id,status FROM provider_accounts
      WHERE id=? AND local_profile_id=? AND provider='chatgpt-plan'`).get(providerAccountId,this.localProfileId) as {id:string;status:string}|undefined;
    if(!provider)fail("provider_account_not_found");
    if(provider.status!=="connected")fail("provider_account_disconnected");
    const normalized=typeof title==="string" && title.trim()?title.trim():"New chat";
    if(normalized.length>200)fail("invalid_conversation_title");
    if(model!==undefined && model!==null && (typeof model!=="string" || model.length>200))fail("invalid_model");
    const id=randomUUID(),now=new Date().toISOString();
    this.db.prepare(`INSERT INTO conversations(
      id,local_profile_id,provider_account_id,title,model,status,created_at,updated_at,metadata_json
    ) VALUES(?,?,?,?,?,'active',?,?,'{}')`)
      .run(id,this.localProfileId,providerAccountId,normalized,model??null,now,now);
    return this.open(id);
  }

  startTurn(id: string, model: string, content: string | null): MessageDto[] {
    return this.db.transaction(() => {
      const result = this.db.prepare(`UPDATE conversations SET model=?
        WHERE id=? AND local_profile_id=? AND status='active'`).run(model,id,this.localProfileId);
      if (result.changes !== 1) fail("conversation_not_active");
      const user = content === null ? [] : [this.append(id,"user",content)];
      return [...user,this.append(id,"assistant","","pending",model)];
    }).immediate();
  }

  rename(id:unknown,title:unknown):ConversationSummary {
    if(!validId(id))fail("conversation_not_found");
    if(typeof title!=="string" || !title.trim() || title.trim().length>200)fail("invalid_conversation_title");
    const result=this.db.prepare(`UPDATE conversations SET title=?,updated_at=?
      WHERE id=? AND local_profile_id=? AND status='active'`)
      .run(title.trim(),new Date().toISOString(),id,this.localProfileId);
    if(result.changes!==1)fail("conversation_not_found");
    return this.summary(id);
  }

  archive(id:unknown):ConversationSummary {
    if(!validId(id))fail("conversation_not_found");
    const result=this.db.prepare(`UPDATE conversations SET status='archived',updated_at=?
      WHERE id=? AND local_profile_id=? AND status='active'`)
      .run(new Date().toISOString(),id,this.localProfileId);
    if(result.changes!==1) {
      const existing=this.db.prepare(SUMMARY_SQL).get(this.localProfileId,id) as Record<string,unknown>|undefined;
      if(!existing || existing.status!=="archived")fail("conversation_not_found");
    }
    return this.summary(id);
  }

  trash(id: unknown): void {
    if (!validId(id)) fail("conversation_not_found");
    const result = this.db.prepare(`UPDATE conversations SET status='deleted',updated_at=?
      WHERE id=? AND local_profile_id=? AND status IN ('active','archived')`)
      .run(new Date().toISOString(),id,this.localProfileId);
    if (result.changes !== 1) fail("conversation_not_found");
  }

  restore(id: unknown): ConversationSummary {
    if (!validId(id)) fail("conversation_not_found");
    const result = this.db.prepare(`UPDATE conversations SET status=CASE
        WHEN status='deleted' THEN 'archived' ELSE 'active' END,updated_at=?
      WHERE id=? AND local_profile_id=? AND (status='deleted' OR
        (status='archived' AND provider_account_id IS NOT NULL))`)
      .run(new Date().toISOString(),id,this.localProfileId);
    if (result.changes !== 1) fail("conversation_not_restorable");
    return this.summary(id);
  }

  concurrency(): number {
    const value = this.db.prepare(`SELECT value_json FROM settings
      WHERE local_profile_id=? AND key='chat.concurrency'`).pluck().get(this.localProfileId);
    const limit = Number(value);
    return Number.isInteger(limit) && limit >= 1 && limit <= 16 ? limit : 8;
  }

  setConcurrency(limit: unknown): number {
    if (typeof limit !== "number" || !Number.isInteger(limit) || limit < 1 || limit > 16) fail("invalid_concurrency");
    this.db.prepare(`INSERT INTO settings(local_profile_id,key,value_json,updated_at) VALUES (?,'chat.concurrency',?,?)
      ON CONFLICT(local_profile_id,key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at`)
      .run(this.localProfileId,JSON.stringify(limit),new Date().toISOString());
    return limit;
  }

  append(id:unknown,role:unknown,content:unknown,status:unknown="complete",model?:unknown):MessageDto {
    if(!validId(id))fail("conversation_not_found");
    if(role!=="user" && role!=="assistant" && role!=="developer" && role!=="tool")fail("invalid_message_role");
    if(status!=="pending" && status!=="streaming" && status!=="complete" && status!=="interrupted" && status!=="failed")fail("invalid_message_status");
    if(typeof content!=="string" || content.length>2*1024*1024 ||
       (!content.length && status!=="pending" && status!=="streaming"))fail("invalid_message_content");
    if(model!==undefined && model!==null && (typeof model!=="string" || model.length>200))fail("invalid_model");
    const transaction=this.db.transaction(()=>{
      const conversation=this.db.prepare(`SELECT id,status FROM conversations
        WHERE id=? AND local_profile_id=?`).get(id,this.localProfileId) as {id:string;status:string}|undefined;
      if(!conversation || conversation.status!=="active")fail("conversation_not_active");
      const row=this.db.prepare("SELECT COALESCE(MAX(sequence),0)+1 AS next_sequence FROM messages WHERE conversation_id=?")
        .get(id) as {next_sequence:number};
      const messageId=randomUUID(),now=new Date().toISOString();
      this.db.prepare(`INSERT INTO messages(
        id,conversation_id,sequence,role,content,status,created_at,updated_at,model,token_estimate,provider_response_id,metadata_json
      ) VALUES(?,?,?,?,?,?,?,?,?,NULL,NULL,'{}')`)
        .run(messageId,id,row.next_sequence,role,content,status,now,now,model??null);
      this.db.prepare("UPDATE conversations SET updated_at=?,last_message_at=? WHERE id=?")
        .run(now,now,id);
      return this.db.prepare(`SELECT id,conversation_id,sequence,role,content,status,created_at,updated_at,
        model,token_estimate,provider_response_id FROM messages WHERE id=?`).get(messageId) as Record<string,unknown>;
    });
    return mapMessage(transaction.immediate());
  }

  updateAssistant(id:unknown,messageId:unknown,content:unknown,status:unknown,responseId?:string,usage?:{inputTokens:number;outputTokens:number}):MessageDto {
    if(!validId(id) || !validId(messageId))fail("message_not_found");
    if(typeof content!=="string" || content.length>2*1024*1024)fail("invalid_message_content");
    if(status!=="streaming" && status!=="complete" && status!=="interrupted" && status!=="failed")fail("invalid_message_status");
    if(!content.length && status==="complete")fail("invalid_message_content");
    const now=new Date().toISOString();
    const transaction=this.db.transaction(()=>{
      const result=this.db.prepare(`UPDATE messages SET content=?,status=?,updated_at=?,provider_response_id=?,metadata_json=?
        WHERE id=? AND conversation_id=? AND role='assistant'
          AND status IN('pending','streaming')
          AND EXISTS(SELECT 1 FROM conversations c WHERE c.id=messages.conversation_id
            AND c.local_profile_id=? AND c.status='active')`)
        .run(content,status,now,responseId??null,JSON.stringify(usage?{usage}:{}),messageId,id,this.localProfileId);
      if(result.changes!==1)fail("message_not_found");
      this.db.prepare("UPDATE conversations SET updated_at=? WHERE id=? AND local_profile_id=?")
        .run(now,id,this.localProfileId);
      return this.db.prepare(`SELECT id,conversation_id,sequence,role,content,status,created_at,updated_at,
        model,token_estimate,provider_response_id FROM messages WHERE id=?`).get(messageId) as Record<string,unknown>;
    });
    return mapMessage(transaction.immediate());
  }

  recoverInterrupted():number {
    const now=new Date().toISOString();
    const result=this.db.prepare(`UPDATE messages SET status='interrupted',updated_at=?
      WHERE status IN('pending','streaming') AND conversation_id IN(
        SELECT id FROM conversations WHERE local_profile_id=? AND status='active'
      )`).run(now,this.localProfileId);
    return result.changes;
  }

  search(query:unknown,limit=20):SearchHit[] {
    if(typeof query!=="string" || query.length>500)fail("invalid_search_query");
    const terms=query.trim().split(/\s+/).filter(Boolean);
    if(!terms.length)return [];
    const match=terms.map(term=>'"'+term.replaceAll('"','""')+'"').join(" AND ");
    const bounded=Math.max(1,Math.min(100,Math.trunc(limit)));
    const rows=this.db.prepare(`SELECT m.id,m.conversation_id,m.sequence,m.role,m.content,m.status,m.created_at,m.updated_at,
      m.model,m.token_estimate,m.provider_response_id,c.title AS conversation_title,bm25(messages_fts) AS rank
      FROM messages_fts JOIN messages m ON m.id=messages_fts.message_id
      JOIN conversations c ON c.id=m.conversation_id
      WHERE messages_fts MATCH ? AND c.local_profile_id=? AND c.status!='deleted'
      ORDER BY rank,m.created_at DESC LIMIT ?`).all(match,this.localProfileId,bounded) as Record<string,unknown>[];
    return rows.map(row=>({...mapMessage(row),conversationTitle:String(row.conversation_title),rank:Number(row.rank)}));
  }
}
