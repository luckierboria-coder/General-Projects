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
export type MemoryKind = "preference" | "project" | "conversation" | "decision" | "task" | "technical";
export type MemoryScope = "conversation" | "project" | "user";
export interface MemoryPreference {
  extract: boolean;
  share: boolean;
  project: string;
  disabled: readonly MemoryKind[];
}
export interface MemorySource {
  messageId: string;
  conversationId: string;
  sequence: number;
}
export interface MemoryEntry {
  id: string;
  kind: MemoryKind;
  scope: MemoryScope;
  content: string;
  importance: number;
  state: "active" | "superseded" | "archived";
  updatedAt: string;
  supersededBy: string | null;
  sources: MemorySource[];
}
export interface ContextUsage {
  inputTokens: number;
  inputLimit: number;
  reservedOutputTokens: number;
  summaryRevision: number;
  estimated: boolean;
}
export interface ChatUpdate {
  conversationId: string;
  messages: ConversationMessage[];
  model: string;
  context?: ContextUsage;
}
export interface ConversationDetail { conversation:ConversationSummary; messages:ConversationMessage[]; hasOlder?:boolean }
export interface ConversationSearchHit extends ConversationMessage { conversationTitle:string; rank:number }
export type LocalToolName = "pic_list_directory" | "pic_read_file" | "pic_write_file" | "pic_execute_process" | "pic_execute_powershell";
export interface LocalWorkspace { id: string; label: string; path: string; available: boolean }
export interface LocalToolDefinition {
  type: "function"; name: LocalToolName; description: string; strict: true;
  approval: "none" | "per-call";
  parameters: { type: "object"; properties: Record<string, unknown>; required: string[]; additionalProperties: false };
}
export interface LocalToolExecution { toolCallId: string; toolName: LocalToolName; output: string }
export interface LocalChatAction {
  proposalId: string;
  messageId: string;
  tool: LocalToolName;
  workspaceLabel: string;
  state: "ready" | "running" | "result";
}
export type Result<T> = { ok: true; value: T } | { ok: false; code: string; status?: number; requestId?: string };
export const TEST_PROMPT = "Reply with exactly: PIC connection OK";
export type SignInBrowserState = "idle" | "preparing" | "opening" | "waiting" | "browser_unavailable";
export interface PicBridge {
  getStatus(): Promise<PicStatus>;
  accounts(): Promise<Result<AccountState>>;
  signIn(mode: "new" | "selected", profileId?: string): Promise<Result<AccountState>>;
  cancelSignIn(): Promise<Result<void>>;
  copySignInLink(): Promise<Result<void>>;
  onSignInBrowserState(listener: (state: SignInBrowserState) => void): () => void;
  selectAccount(id: string): Promise<Result<AccountState>>;
  disconnect(): Promise<Result<AccountState>>;
  models(): Promise<Result<ModelChoice[]>>;
  testResponse(profileId: string, model: string): Promise<Result<{ text: string }>>;
  cancelResponse(): Promise<Result<void>>;
  onDelta(listener: (text: string) => void): () => void;
  manageUsage(): Promise<Result<void>>;
  listProviders(): Promise<Result<ProviderOption[]>>;
  listConversations(status?: ConversationSummary["status"]): Promise<Result<ConversationSummary[]>>;
  createConversation(providerAccountId:string,model?:string|null,title?:string): Promise<Result<ConversationDetail>>;
  openConversation(id:string,before?:number): Promise<Result<ConversationDetail>>;
  renameConversation(id:string,title:string): Promise<Result<ConversationSummary>>;
  archiveConversation(id:string): Promise<Result<ConversationSummary>>;
  trashConversation(id: string): Promise<Result<void>>;
  restoreConversation(id: string): Promise<Result<ConversationSummary>>;
  getConcurrency(): Promise<Result<number>>;
  setConcurrency(limit: number): Promise<Result<number>>;
  exportChats(id?: string): Promise<Result<boolean>>;
  importChats(): Promise<Result<number | null>>;
  saveDeviceBackup(): Promise<Result<boolean>>;
  restoreDeviceBackup(): Promise<Result<boolean>>;
  checkIntegrity(): Promise<Result<void>>;
  listMemories(id: string, query?: string, since?: string): Promise<Result<MemoryEntry[]>>;
  memoryPreferences(id: string): Promise<Result<MemoryPreference>>;
  setMemoryPreferences(id: string, preferences: MemoryPreference): Promise<Result<MemoryPreference>>;
  captureMemory(id: string, messageId: string, kind: MemoryKind, scope: MemoryScope, importance: number): Promise<Result<string>>;
  reviseMemory(id: string, memoryId: string, content: string): Promise<Result<string>>;
  deleteMemory(id: string, memoryId: string): Promise<Result<void>>;
  chatModels(id: string): Promise<Result<ModelChoice[]>>;
  sendChat(id: string, model: string, content: string | null, workspaceId?: string): Promise<Result<void>>;
  listLocalWorkspaces(): Promise<Result<LocalWorkspace[]>>;
  addLocalWorkspaces(): Promise<Result<LocalWorkspace[]>>;
  removeLocalWorkspace(id: string): Promise<Result<LocalWorkspace[]>>;
  listLocalTools(): Promise<Result<LocalToolDefinition[]>>;
  getLocalChatAction(id: string): Promise<Result<LocalChatAction|null>>;
  runLocalChatAction(id: string, proposalId: string): Promise<Result<LocalChatAction>>;
  cancelLocalChatAction(id: string): Promise<Result<boolean>>;
  continueLocalChat(id: string, proposalId: string, model: string): Promise<Result<void>>;
  cancelChat(id: string): Promise<Result<void>>;
  onChatUpdate(listener: (update: ChatUpdate) => void): () => void;
  searchConversations(query:string,limit?:number): Promise<Result<ConversationSearchHit[]>>;
}
