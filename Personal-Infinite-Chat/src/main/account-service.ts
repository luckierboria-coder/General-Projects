import type { ChatGPTClient, LoginProfile, SessionState } from "@siwc/local";
import { TEST_PROMPT, type AccountState, type ModelChoice, type Result } from "../shared/api.ts";

function publicProfile(profile: LoginProfile) {
  return {
    id: profile.id, label: profile.label, identityLabel: profile.identity?.email ?? profile.identity?.name ?? "", status: profile.status, sharing: profile.sharing,
    pending: profile.pending === true, requiresNewRegistration: profile.requiresNewRegistration === true
  };
}

// Only known error codes cross IPC. Raw errors may contain submitted data.
const knownCodes = new Set([
  "storage_encryption_unavailable", "storage_decryption_failed", "storage_encrypted_invalid",
  "storage_provider_mismatch", "storage_encryption_failed", "storage_too_large", "invalid_config",
  "sign_in_required", "sharing_not_enabled", "connection_busy", "connection_changed",
  "profile_not_found", "registration_upgrade_required", "cancelled", "sign_in_failed",
  "invalid_token", "invalid_grant", "account_mismatch", "refresh_not_ready",
  "subscription_sharing_usage_limit_exceeded", "subscription_sharing_usage_unavailable",
  "model_not_found", "network_error", "stream_interrupted", "response_incomplete",
  "response_too_large", "invalid_stream", "api_error", "invalid_request",
  "model_not_available", "account_changed", "invalid_argument",
  "provider_account_conflict","provider_account_not_found","provider_account_disconnected",
  "conversation_not_found","conversation_not_active","invalid_conversation_title","invalid_model",
  "invalid_message_role","invalid_message_status","invalid_message_content","message_not_found","invalid_search_query",
  "local_agent_settings_invalid","local_agent_invalid_workspace","local_agent_workspace_unavailable",
  "local_agent_workspace_not_directory","local_agent_workspace_limit","local_agent_workspace_not_found",
  "local_agent_invalid_path","local_agent_path_outside_workspace","local_agent_path_not_found",
  "local_agent_sensitive_path_blocked","local_agent_not_directory","local_agent_not_file",
  "local_agent_file_too_large","local_agent_binary_file","local_agent_approval_failed",
  "local_agent_approval_denied","local_agent_invalid_arguments","local_agent_invalid_tool_call",
  "local_agent_tool_call_active","local_agent_unknown_tool","local_agent_parent_not_found",
  "local_agent_symlink_not_allowed","local_agent_file_exists","local_agent_file_write_failed",
  "local_agent_invalid_executable","local_agent_invalid_timeout","local_agent_process_start_failed",
  "local_agent_powershell_windows_only","local_agent_invalid_script","local_agent_unavailable"
]);
export function failure(error: unknown): Result<never> {
  const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
  return { ok: false, code: typeof code === "string" && knownCodes.has(code) ? code : "operation_failed" };
}
function reject(code: string): never { throw { code }; }
function validId(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9._:-]{1,200}$/.test(value);
}
export class AccountService {
  private busy: "sign-in" | "change" | "models" | "response" | null = null;
  private abort: AbortController | null = null;
  private catalog: { profileId: string; models: ModelChoice[] } | null = null;
  private readonly client: ChatGPTClient;
  constructor(client: ChatGPTClient) { this.client = client; }
  private async run<T>(kind: NonNullable<AccountService["busy"]>, action: () => Promise<T>): Promise<Result<T>> {
    if (this.busy) return { ok: false, code: "connection_busy" };
    this.busy = kind;
    try { return { ok: true, value: await action() }; }
    catch (error) { return failure(error); }
    finally { this.busy = null; this.abort = null; }
  }
  private async snapshot(): Promise<AccountState> {
    const session: SessionState = await this.client.getSession();
    const profiles = await this.client.listProfiles();
    return { status: session.status, sharing: session.sharing,
      profileId: session.profileId ?? null, profiles: profiles.map(publicProfile) };
  }
  async accounts(): Promise<Result<AccountState>> {
    return this.run("change", () => this.snapshot());
  }
  signIn(mode: unknown, id?: unknown): Promise<Result<AccountState>> {
    return this.run("sign-in", async () => {
      if (mode !== "new" && mode !== "selected") reject("invalid_argument");
      this.catalog = null;
      const controller = new AbortController();
      this.abort = controller;
      if (mode === "new") {
        if (id !== undefined) reject("invalid_argument");
        await this.client.signIn({ newProfile: true, signal: controller.signal });
      } else {
        if (!validId(id)) reject("invalid_argument");
        const profiles = await this.client.listProfiles();
        if (!profiles.some(p => p.id === id)) reject("profile_not_found");
        if (controller.signal.aborted) reject("cancelled");
        await this.client.signIn({ profileId: id, reconsent: true, signal: controller.signal });
      }
      return this.snapshot();
    });
  }
  cancelSignIn(): Result<void> {
    if (this.busy === "sign-in") { this.abort?.abort(); this.client.cancelSignIn(); }
    return { ok: true, value: undefined };
  }
  select(id: unknown): Promise<Result<AccountState>> {
    return this.run("change", async () => {
      if (!validId(id)) reject("invalid_argument");
      this.catalog = null;
      await this.client.selectProfile(id);
      return this.snapshot();
    });
  }
  disconnect(): Promise<Result<AccountState>> {
    return this.run("change", async () => {
      this.catalog = null;
      await this.client.disconnect();
      return this.snapshot();
    });
  }
  models(): Promise<Result<ModelChoice[]>> {
    return this.run("models", async () => {
      this.catalog = null;
      const state = await this.client.getSession();
      if (state.status !== "connected" || !state.profileId) reject("sign_in_required");
      if (!state.sharing) reject("sharing_not_enabled");
      const list = await this.client.listModels();
      const after = await this.client.getSession();
      if (after.profileId !== state.profileId || after.status !== "connected" || !after.sharing) reject("account_changed");
      const models = list.map(m => ({ slug: m.slug, displayName: m.displayName }));
      this.catalog = { profileId: state.profileId, models };
      return models;
    });
  }
  testResponse(profileId: unknown, model: unknown, onDelta: (delta: string) => void): Promise<Result<{text: string}>> {
    return this.run("response", async () => {
      if (!validId(profileId) || typeof model !== "string") reject("invalid_argument");
      const controller = new AbortController();
      this.abort = controller;
      const state = await this.client.getSession();
      if (state.status !== "connected" || !state.sharing || state.profileId !== profileId) reject("account_changed");
      if (this.catalog?.profileId !== profileId || !this.catalog.models.some(m => m.slug === model)) reject("model_not_available");
      if (controller.signal.aborted) reject("cancelled");
      const result = await this.client.streamResponse({ model, input: TEST_PROMPT, signal: controller.signal,
        onDelta: delta => { if (!controller.signal.aborted) onDelta(delta); } });
      if (controller.signal.aborted) reject("cancelled");
      return { text: result.text };
    });
  }
  cancelResponse(): Result<void> {
    if (this.busy === "response") this.abort?.abort();
    return { ok: true, value: undefined };
  }
  close(): void { this.cancelSignIn(); this.cancelResponse(); }
}
