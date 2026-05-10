import type { Settings, CachedData } from "./types";
import { DEFAULT_SETTINGS } from "./types";

export async function getSettings(): Promise<Settings> {
  const result = await chrome.storage.sync.get("settings");
  return { ...DEFAULT_SETTINGS, ...(result.settings ?? {}) };
}

export async function saveSettings(settings: Settings): Promise<void> {
  await chrome.storage.sync.set({ settings });
}

export async function getCachedData(): Promise<CachedData | null> {
  const result = await chrome.storage.local.get("cachedData");
  return result.cachedData ?? null;
}

export async function setCachedData(data: CachedData): Promise<void> {
  await chrome.storage.local.set({ cachedData: data });
}

export async function getAuthenticatedUser(): Promise<string | null> {
  const result = await chrome.storage.local.get("githubUser");
  return result.githubUser ?? null;
}

export async function setAuthenticatedUser(login: string): Promise<void> {
  await chrome.storage.local.set({ githubUser: login });
}
