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
}
