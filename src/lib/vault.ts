import {
  deriveKey,
  encryptJson,
  decryptJson,
  newSalt,
  toBase64,
  fromBase64,
  KDF_ITERATIONS,
  type CipherPayload,
} from "./crypto";
import { browser } from "./browser";

const ENCRYPTED_PAT_KEY = "encryptedPat";
const SESSION_PAT_KEY = "pat";
// Legacy key — present on upgrades from the old vault-everything design
const LEGACY_VAULT_KEY = "vault";

interface EncryptedPatBlob {
  version: 1;
  kdf: { name: "PBKDF2"; hash: "SHA-256"; iterations: number; salt: string };
  payload: CipherPayload;
}

export async function isVaultPresent(): Promise<boolean> {
  const r = await browser.storage.local.get(ENCRYPTED_PAT_KEY);
  return !!r[ENCRYPTED_PAT_KEY];
}

export async function isUnlocked(): Promise<boolean> {
  const r = await browser.storage.session.get(SESSION_PAT_KEY);
  return !!r[SESSION_PAT_KEY];
}

export async function getSessionPat(): Promise<string | null> {
  const r = await browser.storage.session.get(SESSION_PAT_KEY);
  return (r[SESSION_PAT_KEY] as string | undefined) ?? null;
}

export async function encryptPat(pat: string, password: string): Promise<void> {
  const salt = newSalt();
  const key = await deriveKey(password, salt);
  const payload = await encryptJson(key, pat);
  const blob: EncryptedPatBlob = {
    version: 1,
    kdf: { name: "PBKDF2", hash: "SHA-256", iterations: KDF_ITERATIONS, salt: toBase64(salt) },
    payload,
  };
  await browser.storage.local.set({ [ENCRYPTED_PAT_KEY]: blob });
  await browser.storage.session.set({ [SESSION_PAT_KEY]: pat });
}

export async function unlockVault(password: string): Promise<void> {
  const r = await browser.storage.local.get(ENCRYPTED_PAT_KEY);
  const blob = r[ENCRYPTED_PAT_KEY] as EncryptedPatBlob | undefined;
  if (!blob) throw new Error("No encrypted token found.");
  const salt = fromBase64(blob.kdf.salt);
  const key = await deriveKey(password, salt, blob.kdf.iterations);
  // AES-GCM authentication tag verifies the password — throws on mismatch
  const pat = await decryptJson<string>(key, blob.payload);
  await browser.storage.session.set({ [SESSION_PAT_KEY]: pat });
}

export async function clearPat(): Promise<void> {
  await browser.storage.local.remove(ENCRYPTED_PAT_KEY);
  await browser.storage.session.remove(SESSION_PAT_KEY);
}

export async function resetVault(): Promise<void> {
  await browser.storage.local.remove([ENCRYPTED_PAT_KEY, LEGACY_VAULT_KEY]);
  await browser.storage.session.remove(SESSION_PAT_KEY);
}

/** Clears any leftover legacy vault blob from the old encrypt-everything design. */
export async function migrateLegacyVault(): Promise<void> {
  const r = await browser.storage.local.get(LEGACY_VAULT_KEY);
  if (r[LEGACY_VAULT_KEY]) {
    await browser.storage.local.remove(LEGACY_VAULT_KEY);
  }
}
