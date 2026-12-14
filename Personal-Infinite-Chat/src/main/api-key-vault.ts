import { randomUUID } from "node:crypto";
import { mkdir, open, lstat, readFile, rename, unlink } from "node:fs/promises";
import { dirname } from "node:path";
import type { CredentialEncryption } from "@siwc/local";

export interface ApiKeyAccount {
  id: string;
  label: string;
  lastFour: string;
  createdAt: string;
}
interface StoredApiKey extends ApiKeyAccount { key: string }
interface VaultEnvelope { version: 1; provider: string; ciphertext: string }

function invalid(message: string): never { throw Object.assign(new Error(message), { code: message }); }
function validStored(value: unknown): value is StoredApiKey {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return typeof v.id === "string" && /^[0-9a-f-]{36}$/i.test(v.id) &&
    typeof v.label === "string" && v.label.length > 0 && v.label.length <= 100 &&
    typeof v.lastFour === "string" && /^[^\r\n]{4}$/.test(v.lastFour) &&
    typeof v.createdAt === "string" && !Number.isNaN(Date.parse(v.createdAt)) &&
    typeof v.key === "string" && v.key.length >= 20 && v.key.length <= 4096;
}
export function validateApiKey(label: unknown, key: unknown): {label:string; key:string} {
  if (typeof label !== "string" || !label.trim() || label.trim().length > 100)
    invalid("invalid_api_key_label");
  if (typeof key !== "string" || key.length < 20 || key.length > 4096 ||
      key.trim() !== key || /\s|[\u0000-\u001f\u007f]/.test(key))
    invalid("invalid_api_key_format");
  return { label: label.trim(), key };
}

export class ApiKeyVault {
  private readonly filename: string;
  private readonly encryption: CredentialEncryption;
  constructor(filename: string, encryption: CredentialEncryption) {
    this.filename = filename;
    this.encryption = encryption;
  }

  private async available(): Promise<void> {
    let ok = false;
    try { ok = await this.encryption.isAvailable() === true; } catch {}
    if (!ok) invalid("storage_encryption_unavailable");
  }

  private async read(): Promise<StoredApiKey[]> {
    let bytes: Buffer;
    try {
      const stat = await lstat(this.filename);
      if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 2 * 1024 * 1024)
        invalid("api_key_vault_unreadable");
      bytes = await readFile(this.filename);
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") return [];
      throw error;
    }
    let envelope: VaultEnvelope;
    try {
      envelope = JSON.parse(bytes.toString("utf8")) as VaultEnvelope;
      if (envelope.version !== 1 || envelope.provider !== this.encryption.id ||
          typeof envelope.ciphertext !== "string" || !envelope.ciphertext ||
          Buffer.from(envelope.ciphertext, "base64").toString("base64") !== envelope.ciphertext)
        invalid("api_key_vault_unreadable");
    } catch { invalid("api_key_vault_unreadable"); }
    await this.available();
    let payload: unknown;
    try {
      const plaintext = await this.encryption.decrypt(Buffer.from(envelope!.ciphertext, "base64"));
      payload = JSON.parse(plaintext);
    } catch { invalid("api_key_vault_unreadable"); }
    if (!Array.isArray(payload) || payload.length > 100 || !payload.every(validStored))
      invalid("api_key_vault_unreadable");
    const ids = new Set<string>();
    for (const entry of payload) {
      if (ids.has(entry.id)) invalid("api_key_vault_unreadable");
      ids.add(entry.id);
    }
    return payload;
  }

  private async write(entries: StoredApiKey[]): Promise<void> {
    await this.available();
    const encrypted = await this.encryption.encrypt(JSON.stringify(entries));
    if (!(encrypted instanceof Uint8Array) || encrypted.byteLength === 0)
      invalid("api_key_vault_write_failed");
    const envelope: VaultEnvelope = {
      version: 1, provider: this.encryption.id, ciphertext: Buffer.from(encrypted).toString("base64")
    };
    const folder = dirname(this.filename);
    await mkdir(folder, { recursive: true, mode: 0o700 });
    const temporary = this.filename + ".tmp-" + randomUUID();
    const handle = await open(temporary, "wx", 0o600);
    try {
      try {
        await handle.writeFile(JSON.stringify(envelope), "utf8");
        await handle.sync();
      } finally { await handle.close(); }
      await rename(temporary, this.filename);
    } catch (error) {
      try { await unlink(temporary); } catch {}
      throw error;
    }
  }

  async list(): Promise<ApiKeyAccount[]> {
    return (await this.read()).map(({id,label,lastFour,createdAt}) => ({id,label,lastFour,createdAt}));
  }

  async add(label: unknown, key: unknown): Promise<ApiKeyAccount> {
    const input = validateApiKey(label, key);
    const entries = await this.read();
    if (entries.some(entry => entry.key === input.key)) invalid("api_key_duplicate");
    if (entries.length >= 100) invalid("api_key_limit_reached");
    const entry: StoredApiKey = {
      id: randomUUID(), label: input.label, key: input.key,
      lastFour: input.key.slice(-4), createdAt: new Date().toISOString()
    };
    await this.write([...entries, entry]);
    return {id:entry.id,label:entry.label,lastFour:entry.lastFour,createdAt:entry.createdAt};
  }

  async get(id: string): Promise<string> {
    const entry = (await this.read()).find(item => item.id === id);
    if (!entry) invalid("api_key_not_found");
    return entry.key;
  }

  async remove(id: string): Promise<void> {
    const entries = await this.read();
    if (!entries.some(item => item.id === id)) invalid("api_key_not_found");
    await this.write(entries.filter(item => item.id !== id));
  }
}
