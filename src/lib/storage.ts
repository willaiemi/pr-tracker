import type { Settings, CachedData } from "./types";
import { DEFAULT_SETTINGS } from "./types";
import { readVault, writeVault, isUnlocked, isVaultPresent, VaultLockedError } from "./vault";

export { VaultLockedError };

export async function getSettings(): Promise<Settings> {
  if (!(await isVaultPresent()) || !(await isUnlocked())) {
    return { ...DEFAULT_SETTINGS };
  }
  const v = await readVault();
  return normalizeSettings(v.settings);
}

function normalizeSettings(s: Settings): Settings {
  // Old shape stored ignoredPRs as number[] — drop legacy IDs since we can't
  // recover the metadata (repo, number, title, nodeId) needed for cleanup.
  const ignored = s.ignoredPRs as unknown;
  if (Array.isArray(ignored) && ignored.length > 0 && typeof ignored[0] === "number") {
    return { ...s, ignoredPRs: [], snoozedPRs: s.snoozedPRs ?? [] };
  }
  return { ...s, snoozedPRs: s.snoozedPRs ?? [] };
}

export async function saveSettings(settings: Settings): Promise<void> {
  await writeVault({ settings });
}

export async function getCachedData(): Promise<CachedData | null> {
  if (!(await isVaultPresent()) || !(await isUnlocked())) return null;
  const v = await readVault();
  return v.cachedData;
}

export async function setCachedData(data: CachedData): Promise<void> {
  await writeVault({ cachedData: data });
}

export async function getAuthenticatedUser(): Promise<string | null> {
  if (!(await isVaultPresent()) || !(await isUnlocked())) return null;
  const v = await readVault();
  return v.githubUser;
}

export async function setAuthenticatedUser(login: string): Promise<void> {
  await writeVault({ githubUser: login });
}
