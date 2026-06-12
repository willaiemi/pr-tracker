import type { Settings, CachedData } from "./types";
import { DEFAULT_SETTINGS } from "./types";
import { getSessionPat } from "./vault";
import type { TeamCache } from "./teamMembers";
import { browser } from "./browser";

export async function getSettings(): Promise<Settings> {
  const r = await browser.storage.local.get("settings");
  const stored = (r.settings as Partial<Settings> | undefined) ?? {};
  const pat = (await getSessionPat()) ?? "";
  return { ...DEFAULT_SETTINGS, ...stored, pat };
}

function normalizeSettings(s: Settings): Settings {
  // Old shape stored ignoredPRs as number[] — drop legacy IDs
  const ignored = s.ignoredPRs as unknown;
  if (Array.isArray(ignored) && ignored.length > 0 && typeof ignored[0] === "number") {
    return { ...s, ignoredPRs: [], snoozedPRs: s.snoozedPRs ?? [] };
  }
  return { ...s, snoozedPRs: s.snoozedPRs ?? [] };
}

export async function saveSettings(settings: Settings): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { pat: _pat, ...rest } = settings;
  await browser.storage.local.set({ settings: normalizeSettings(rest as Settings) });
}

export async function getCachedData(): Promise<CachedData | null> {
  const r = await browser.storage.local.get("cachedData");
  return (r.cachedData as CachedData | undefined) ?? null;
}

export async function setCachedData(data: CachedData): Promise<void> {
  await browser.storage.local.set({ cachedData: data });
}

export async function getAuthenticatedUser(): Promise<string | null> {
  const r = await browser.storage.local.get("githubUser");
  return (r.githubUser as string | undefined) ?? null;
}

export async function setAuthenticatedUser(login: string): Promise<void> {
  await browser.storage.local.set({ githubUser: login });
}

export async function getTeamMemberCache(): Promise<TeamCache> {
  const r = await browser.storage.local.get("teamMembers");
  return (r.teamMembers as TeamCache | undefined) ?? {};
}

export async function setTeamMemberCache(cache: TeamCache): Promise<void> {
  await browser.storage.local.set({ teamMembers: cache });
}

export async function getNoCiContexts(): Promise<boolean> {
  const r = await browser.storage.local.get("noCiContexts");
  return (r.noCiContexts as boolean | undefined) ?? false;
}

export async function setNoCiContexts(value: boolean): Promise<void> {
  await browser.storage.local.set({ noCiContexts: value });
}
