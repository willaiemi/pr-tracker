import {
  deriveKey,
  encryptJson,
  decryptJson,
  exportKeyRaw,
  importKeyRaw,
  newSalt,
  toBase64,
  fromBase64,
  KDF_ITERATIONS,
  type CipherPayload,
} from "./crypto";
import { DEFAULT_SETTINGS, type Settings, type CachedData } from "./types";
import type { TeamCache } from "./teamMembers";

const VAULT_KEY = "vault";
const SESSION_KEY = "vaultKey";

export interface VaultData {
  settings: Settings;
  cachedData: CachedData | null;
  githubUser: string | null;
  teamMembers: TeamCache;
}

interface VaultFile {
  version: 1;
  kdf: { name: "PBKDF2"; hash: "SHA-256"; iterations: number; salt: string };
  payload: CipherPayload;
}

export class VaultLockedError extends Error {
  constructor() {
    super("Vault is locked");
    this.name = "VaultLockedError";
  }
}

export class VaultMissingError extends Error {
  constructor() {
    super("Vault has not been set up");
    this.name = "VaultMissingError";
  }
}

function emptyVaultData(): VaultData {
  return {
    settings: { ...DEFAULT_SETTINGS },
    cachedData: null,
    githubUser: null,
    teamMembers: {},
  };
}

async function readVaultFile(): Promise<VaultFile | null> {
  const r = await chrome.storage.local.get(VAULT_KEY);
  return (r[VAULT_KEY] as VaultFile | undefined) ?? null;
}

async function writeVaultFile(file: VaultFile): Promise<void> {
  await chrome.storage.local.set({ [VAULT_KEY]: file });
}

async function getSessionKey(): Promise<CryptoKey | null> {
  const r = await chrome.storage.session.get(SESSION_KEY);
  const raw = r[SESSION_KEY] as string | undefined;
  if (!raw) return null;
  try {
    return await importKeyRaw(raw);
  } catch {
    return null;
  }
}

async function setSessionKey(key: CryptoKey): Promise<void> {
  const raw = await exportKeyRaw(key);
  await chrome.storage.session.set({ [SESSION_KEY]: raw });
}

async function clearSessionKey(): Promise<void> {
  await chrome.storage.session.remove(SESSION_KEY);
}

export async function isVaultPresent(): Promise<boolean> {
  return (await readVaultFile()) !== null;
}

export async function isUnlocked(): Promise<boolean> {
  const r = await chrome.storage.session.get(SESSION_KEY);
  return !!r[SESSION_KEY];
}

export async function createVault(
  password: string,
  initial: Partial<VaultData> = {}
): Promise<void> {
  if (await isVaultPresent()) {
    throw new Error("Vault already exists");
  }
  const salt = newSalt();
  const key = await deriveKey(password, salt);
  const data: VaultData = { ...emptyVaultData(), ...initial };
  const payload = await encryptJson(key, data);
  const file: VaultFile = {
    version: 1,
    kdf: {
      name: "PBKDF2",
      hash: "SHA-256",
      iterations: KDF_ITERATIONS,
      salt: toBase64(salt),
    },
    payload,
  };
  await writeVaultFile(file);
  await setSessionKey(key);
}

export async function unlockVault(password: string): Promise<void> {
  const file = await readVaultFile();
  if (!file) throw new VaultMissingError();
  const salt = fromBase64(file.kdf.salt);
  const key = await deriveKey(password, salt, file.kdf.iterations);
  // Authenticated decrypt — throws on wrong password
  await decryptJson<VaultData>(key, file.payload);
  await setSessionKey(key);
}

export async function lockVault(): Promise<void> {
  await clearSessionKey();
}

export async function resetVault(): Promise<void> {
  await chrome.storage.local.remove(VAULT_KEY);
  await clearSessionKey();
}

export async function readVault(): Promise<VaultData> {
  const file = await readVaultFile();
  if (!file) throw new VaultMissingError();
  const key = await getSessionKey();
  if (!key) throw new VaultLockedError();
  const data = await decryptJson<VaultData>(key, file.payload);
  // Merge with defaults so newly added settings fields appear
  return {
    settings: { ...DEFAULT_SETTINGS, ...data.settings },
    cachedData: data.cachedData ?? null,
    githubUser: data.githubUser ?? null,
    teamMembers: data.teamMembers ?? {},
  };
}

export async function writeVault(patch: Partial<VaultData>): Promise<void> {
  const file = await readVaultFile();
  if (!file) throw new VaultMissingError();
  const key = await getSessionKey();
  if (!key) throw new VaultLockedError();
  const current = await decryptJson<VaultData>(key, file.payload);
  const next: VaultData = { ...emptyVaultData(), ...current, ...patch };
  const payload = await encryptJson(key, next);
  await writeVaultFile({ ...file, payload });
}
