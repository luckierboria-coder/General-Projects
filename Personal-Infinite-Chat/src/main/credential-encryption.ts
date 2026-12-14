import type { CredentialEncryption } from "@siwc/local";

export interface ProtectedStorage {
  isEncryptionAvailable(): boolean;
  encryptString(value: string): Buffer;
  decryptString(value: Buffer): string;
}

// Windows DPAPI is the only supported implementation for desktop A.
// Do not substitute plaintext, basic_text, or a hard-coded secret.
export function makeCredentialEncryption(storage: ProtectedStorage, platform = process.platform): CredentialEncryption {
  const available = () => platform === "win32" && storage.isEncryptionAvailable();
  const requireAvailable = () => {
    if (!available()) throw new Error("storage_encryption_unavailable");
  };
  return {
    id: "pic.windows.dpapi.v1",
    isAvailable: available,
    encrypt(value) {
      requireAvailable();
      return storage.encryptString(value);
    },
    decrypt(value) {
      requireAvailable();
      return storage.decryptString(Buffer.from(value));
    }
  };
}
