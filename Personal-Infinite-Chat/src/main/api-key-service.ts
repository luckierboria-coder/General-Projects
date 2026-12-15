import OpenAI from "openai";
import type { PicDatabase } from "./database.js";
import type { ApiKeyVault, ApiKeyAccount } from "./api-key-vault.js";
import type { ModelChoice, Result, ApiKeyState } from "../shared/api.js";

import type { ChatInput, ProviderAdapter, ProviderRequest, ProviderResponse } from "./provider-adapter.js";

interface ApiModel { id: string }
interface ApiStreamEvent {
  type: string;
  delta?: string;
  response?: { id: string; usage?: { input_tokens: number; output_tokens: number } | null };
}
interface ApiClient {
  models: { list(options?: { signal?: AbortSignal }): Promise<{ data: ApiModel[] }> };
  responses: {
    create(body: { model: string; input: string | ChatInput[]; stream: true; store: false; instructions?: string; max_output_tokens?: number }, options?: { signal?: AbortSignal }): Promise<AsyncIterable<ApiStreamEvent>>;
  };
}
type ClientFactory = (key: string) => ApiClient;
const TEST_PROMPT = "Reply with exactly: PIC API key connection OK";

function codeFor(error: unknown): string {
  if (error && typeof error === "object") {
    const e = error as { name?: string; status?: number; code?: string };
    if (e.name === "AbortError" || e.name === "APIUserAbortError") return "cancelled";
    if (e.status === 401) return "invalid_api_key";
    if (e.status === 403) return "api_permission_denied";
    if (e.status === 404) return "api_model_not_found";
    if (e.status === 429) return "api_rate_limited";
    if (typeof e.status === "number" && e.status >= 500) return "api_provider_unavailable";
    if (typeof e.code === "string" && [
      "storage_encryption_unavailable","api_key_duplicate","api_key_not_found",
      "api_key_vault_unreadable","api_key_vault_write_failed","invalid_api_key_label","api_account_metadata_conflict",
      "invalid_api_key_format","api_key_limit_reached","cancelled","api_response_failed",
      "api_response_incomplete","api_model_not_available","api_connection_busy"
    ].includes(e.code)) return e.code;
  }
  return "api_request_failed";
}
function fail(code: string): never { throw Object.assign(new Error(code), { code }); }
function validateApiKeyInput(label:unknown,key:unknown):{label:string;key:string} {
  if(typeof label!=="string" || !label.trim() || label.trim().length>100) fail("invalid_api_key_label");
  if(typeof key!=="string" || key.length<20 || key.length>4096 || key.trim()!==key || /\s|[\u0000-\u001f\u007f]/.test(key))
    fail("invalid_api_key_format");
  return {label:label.trim(),key};
}

export class ApiKeyService implements ProviderAdapter {
  private readonly chatCatalog = new Map<string, Set<string>>();
  private activeId: string | null = null;
  private catalog: { accountId: string; models: string[] } | null = null;
  private busy = false;
  private abort: AbortController | null = null;
  private readonly vault: ApiKeyVault;
  private readonly db: PicDatabase;
  private readonly localProfileId: string;
  private readonly makeClient: ClientFactory;

  constructor(vault: ApiKeyVault, db: PicDatabase, localProfileId: string, makeClient?: ClientFactory) {
    this.vault = vault;
    this.db = db;
    this.localProfileId = localProfileId;
    this.makeClient = makeClient ?? (key => new OpenAI({ apiKey:key, baseURL:"https://api.openai.com/v1",
      organization:null,project:null,maxRetries:0,timeout:60_000,logLevel:"warn",
      fetchOptions:{redirect:"error"},defaultHeaders:{authorization:`Bearer ${key}`,
        "openai-organization":null,"openai-project":null} }) as unknown as ApiClient);
  }

  private async run<T>(action: (signal: AbortSignal) => Promise<T>): Promise<Result<T>> {
    if (this.busy) return {ok:false,code:"api_connection_busy"};
    this.busy = true;
    const controller = new AbortController();
    this.abort = controller;
    try { return {ok:true,value:await action(controller.signal)}; }
    catch (error) { return {ok:false,code:codeFor(error)}; }
    finally { this.busy = false; this.abort = null; }
  }

  private async syncMetadata(entries: ApiKeyAccount[]): Promise<void> {
    const ids = new Set(entries.map(item => item.id));
    this.db.prepare("UPDATE provider_accounts SET status='disconnected' WHERE local_profile_id=? AND provider='openai-api'")
      .run(this.localProfileId);
    for (const item of entries) {
      const existing = this.db.prepare("SELECT id, local_profile_id, provider FROM provider_accounts WHERE id=?").get(item.id) as
        {id:string;local_profile_id:string;provider:string}|undefined;
      if (existing && (existing.local_profile_id !== this.localProfileId || existing.provider !== "openai-api"))
        fail("api_account_metadata_conflict");
      if (existing) {
        this.db.prepare("UPDATE provider_accounts SET label=?,status='connected',metadata_json=?,updated_at=? WHERE id=?")
          .run(item.label, JSON.stringify({lastFour:item.lastFour}), new Date().toISOString(), item.id);
      } else {
        const now = new Date().toISOString();
        this.db.prepare(`INSERT INTO provider_accounts(
          id,local_profile_id,provider,label,provider_subject,status,metadata_json,created_at,updated_at
        ) VALUES(?,?,'openai-api',?,NULL,'connected',?,?,?)`)
          .run(item.id,this.localProfileId,item.label,JSON.stringify({lastFour:item.lastFour}),now,now);
      }
    }
    if (this.activeId && !ids.has(this.activeId)) { this.activeId = null; this.catalog = null; }
  }

  private async snapshot(): Promise<ApiKeyState> {
    const accounts = await this.vault.list();
    await this.syncMetadata(accounts);
    return {accounts,activeId:this.activeId};
  }

  async list(): Promise<Result<ApiKeyState>> {
    try { return {ok:true,value:await this.snapshot()}; }
    catch (error) { return {ok:false,code:codeFor(error)}; }
  }

  add(label: unknown, key: unknown): Promise<Result<ApiKeyState>> {
    return this.run(async signal => {
      const input = validateApiKeyInput(label,key);
      const client = this.makeClient(input.key);
      // Authentication check only: GET /v1/models does not generate model output.
      await client.models.list({signal});
      if (signal.aborted) fail("cancelled");
      const account = await this.vault.add(input.label,input.key);
      try {
        const existing = this.db.prepare("SELECT id,local_profile_id,provider FROM provider_accounts WHERE id=?").get(account.id) as
          {id:string;local_profile_id:string;provider:string}|undefined;
        if (existing) fail("api_account_metadata_conflict");
        const now = new Date().toISOString();
        this.db.prepare(`INSERT INTO provider_accounts(
          id,local_profile_id,provider,label,provider_subject,status,metadata_json,created_at,updated_at
        ) VALUES(?,?,'openai-api',?,NULL,'connected',?,?,?)`)
          .run(account.id,this.localProfileId,account.label,JSON.stringify({lastFour:account.lastFour}),now,now);
      } catch (error) {
        await this.vault.remove(account.id);
        throw error;
      }
      this.activeId = account.id;
      this.catalog = null;
      return this.snapshot();
    });
  }

  select(id: unknown): Promise<Result<ApiKeyState>> {
    return this.run(async signal => {
      if (typeof id !== "string" || !id) fail("api_key_not_found");
      await this.vault.get(id);
      if (signal.aborted) fail("cancelled");
      this.activeId = id;
      this.catalog = null;
      return this.snapshot();
    });
  }

  remove(id: unknown): Promise<Result<ApiKeyState>> {
    return this.run(async () => {
      if (typeof id !== "string" || !id) fail("api_key_not_found");
      await this.vault.remove(id);
      this.chatCatalog.delete(id);
      this.db.prepare("UPDATE provider_accounts SET status='disconnected' WHERE id=? AND local_profile_id=? AND provider='openai-api'")
        .run(id,this.localProfileId);
      if (this.activeId === id) { this.activeId = null; this.catalog = null; }
      return this.snapshot();
    });
  }

  models(): Promise<Result<ModelChoice[]>> {
    return this.run(async signal => {
      if (!this.activeId) fail("api_key_not_found");
      const accountId = this.activeId;
      const key = await this.vault.get(accountId);
      const page = await this.makeClient(key).models.list({signal});
      if (signal.aborted) fail("cancelled");
      if (this.activeId !== accountId) fail("api_key_not_found");
      const models = page.data.filter(item => typeof item.id === "string" && item.id.length > 0)
        .map(item => ({slug:item.id,displayName:item.id}));
      this.catalog = {accountId,models:models.map(item=>item.slug)};
      return models;
    });
  }

  testResponse(id: unknown, model: unknown, onDelta: (delta:string)=>void): Promise<Result<{text:string}>> {
    return this.run(async signal => {
      if (typeof id !== "string" || typeof model !== "string" || this.activeId !== id) fail("api_key_not_found");
      if (!this.catalog || this.catalog.accountId !== id || !this.catalog.models.includes(model))
        fail("api_model_not_available");
      const {text} = await this.stream(id, model, TEST_PROMPT, signal, onDelta);
      return {text};
    });
  }

  private async stream(id: string, model: string, input: string | ChatInput[],
    signal: AbortSignal, onDelta: (delta: string) => void,
    instructions?: string, maxOutputTokens?: number): Promise<ProviderResponse> {
    const key = await this.vault.get(id);
    signal.throwIfAborted();
    const stream = await this.makeClient(key).responses.create({model,input,stream:true,store:false,
      ...(instructions ? {instructions} : {}),
      ...(maxOutputTokens === undefined ? {} : {max_output_tokens:maxOutputTokens})},{signal});
    let completed = false;
    let text = "";
    let responseId: string | undefined;
    let usage: ProviderResponse["usage"];
    for await (const event of stream) {
      signal.throwIfAborted();
      if ((event.type === "response.output_text.delta" || event.type === "response.refusal.delta") &&
          typeof event.delta === "string") {
        onDelta(event.delta);
        text += event.delta;
      } else if (event.type === "response.completed") {
        completed = true;
        responseId = event.response?.id;
        const reported = event.response?.usage;
        if (reported) usage = {inputTokens: reported.input_tokens, outputTokens: reported.output_tokens};
      } else if (["response.failed", "response.incomplete", "error"].includes(event.type)) {
        fail(event.type === "response.incomplete" ? "api_response_incomplete" : "api_response_failed");
      }
    }
    signal.throwIfAborted();
    if (!completed) fail("api_response_incomplete");
    return {text, responseId, usage};
  }

  async chatModels(accountId: string, signal: AbortSignal): Promise<Result<ModelChoice[]>> {
    try {
      this.requireChatAccount(accountId);
      const key = await this.vault.get(accountId);
      signal.throwIfAborted();
      const page = await this.makeClient(key).models.list({signal});
      this.requireChatAccount(accountId);
      const models = page.data.filter(item => item.id.length > 0 && item.id.length <= 200)
        .map(item => ({slug:item.id,displayName:item.id}));
      this.chatCatalog.set(accountId, new Set(models.map(model => model.slug)));
      return {ok:true,value:models};
    } catch (error) { return {ok:false,code:codeFor(error)}; }
  }

  async streamChat(request: ProviderRequest): Promise<Result<ProviderResponse>> {
    try {
      this.requireChatAccount(request.accountId);
      if (!this.chatCatalog.get(request.accountId)?.has(request.model)) fail("api_model_not_available");
      return {ok:true,value:await this.stream(request.accountId, request.model, request.input, request.signal,
        request.onDelta, request.instructions, request.maxOutputTokens)};
    } catch (error) { return {ok:false,code:codeFor(error)}; }
  }

  private requireChatAccount(id: string): void {
    if (!this.db.prepare(`SELECT id FROM provider_accounts
      WHERE id=? AND local_profile_id=? AND provider='openai-api' AND status='connected'`).get(id,this.localProfileId))
      fail("api_key_not_found");
  }

  cancel(): Result<void> {
    this.abort?.abort();
    return {ok:true,value:undefined};
  }
  close(): void { this.cancel(); }
}
