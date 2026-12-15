export interface PicStatus {
  ready: boolean;
  appVersion: string;
  schemaVersion: number;
}
export type ConnectionStatus = "disconnected" | "connecting" | "connected" | "reauth_required";
export interface AccountProfile {
  id: string;
  label: string;
  identityLabel: string;
  status: ConnectionStatus;
  sharing: boolean;
  pending: boolean;
  requiresNewRegistration: boolean;
}
export interface AccountState {
  status: ConnectionStatus;
  sharing: boolean;
  profileId: string | null;
  profiles: AccountProfile[];
}
export interface ModelChoice { slug: string; displayName: string }
export interface ApiKeyAccount { id:string; label:string; lastFour:string; createdAt:string }
export interface ApiKeyState { accounts:ApiKeyAccount[]; activeId:string|null }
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
export interface ConversationMessage {
  id:string; conversationId:string; sequence:number; role:"user"|"assistant"|"developer"|"tool";
  content:string; status:"pending"|"streaming"|"complete"|"interrupted"|"failed";
  createdAt:string; updatedAt:string; model:string|null; tokenEstimate:number|null; providerResponseId:string|null;
}
export interface ConversationDetail { conversation:ConversationSummary; messages:ConversationMessage[] }
export interface ConversationSearchHit extends ConversationMessage { conversationTitle:string; rank:number }
export type LocalToolName =
  | "pic_list_directory" | "pic_read_file" | "pic_write_file"
  | "pic_execute_process" | "pic_execute_powershell";
export interface LocalWorkspace { id: string; label: string; path: string; available: boolean }
export interface LocalToolDefinition {
  type: "function"; name: LocalToolName; description: string; strict: true;
  approval: "none" | "per-call";
  parameters: { type: "object"; properties: Record<string, unknown>; required: string[]; additionalProperties: false };
}
export interface LocalToolExecution { toolCallId: string; toolName: LocalToolName; output: string }
export type Result<T> = { ok: true; value: T } | { ok: false; code: string };
export const TEST_PROMPT = "Reply with exactly: PIC connection OK";
export interface PicBridge {
  getStatus(): Promise<PicStatus>;
  accounts(): Promise<Result<AccountState>>;
  signIn(mode: "new" | "selected", profileId?: string): Promise<Result<AccountState>>;
  cancelSignIn(): Promise<Result<void>>;
  selectAccount(id: string): Promise<Result<AccountState>>;
  disconnect(): Promise<Result<AccountState>>;
  models(): Promise<Result<ModelChoice[]>>;
  testResponse(profileId: string, model: string): Promise<Result<{ text: string }>>;
  cancelResponse(): Promise<Result<void>>;
  onDelta(listener: (text: string) => void): () => void;
  manageUsage(): Promise<Result<void>>;
  apiKeyAccounts(): Promise<Result<ApiKeyState>>;
  addApiKey(label:string,key:string): Promise<Result<ApiKeyState>>;
  selectApiKey(id:string): Promise<Result<ApiKeyState>>;
  removeApiKey(id:string): Promise<Result<ApiKeyState>>;
  apiKeyModels(): Promise<Result<ModelChoice[]>>;
  apiKeyTest(id:string,model:string): Promise<Result<{text:string}>>;
  cancelApiKeyRequest(): Promise<Result<void>>;
  onApiKeyDelta(listener:(text:string)=>void):()=>void;
  manageApiBilling(): Promise<Result<void>>;
  listProviders(): Promise<Result<ProviderOption[]>>;
  listConversations(): Promise<Result<ConversationSummary[]>>;
  createConversation(providerAccountId:string,model?:string|null,title?:string): Promise<Result<ConversationDetail>>;
  openConversation(id:string): Promise<Result<ConversationDetail>>;
  renameConversation(id:string,title:string): Promise<Result<ConversationSummary>>;
  archiveConversation(id:string): Promise<Result<ConversationSummary>>;
  appendConversationMessage(id:string,role:"user"|"assistant"|"developer"|"tool",content:string,status?:ConversationMessage["status"],model?:string|null): Promise<Result<ConversationMessage>>;
  updateConversationAssistant(id:string,messageId:string,content:string,status:"streaming"|"complete"|"interrupted"|"failed"): Promise<Result<ConversationMessage>>;
  searchConversations(query:string,limit?:number): Promise<Result<ConversationSearchHit[]>>;
  listLocalWorkspaces(): Promise<Result<LocalWorkspace[]>>;
  addLocalWorkspaces(): Promise<Result<LocalWorkspace[]>>;
  removeLocalWorkspace(id:string): Promise<Result<LocalWorkspace[]>>;
  listLocalTools(): Promise<Result<LocalToolDefinition[]>>;
  invokeLocalTool(toolCallId:string,name:LocalToolName,args:Record<string,unknown>): Promise<Result<LocalToolExecution>>;
  cancelLocalTool(toolCallId:string): Promise<Result<boolean>>;
}
