import { readVault, writeVault, isVaultPresent, isUnlocked } from "./vault";

const TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

export interface TeamCacheEntry {
  logins: string[];
  fetchedAt: number;
}

export type TeamCache = Record<string, TeamCacheEntry>;

async function readCache(): Promise<TeamCache> {
  if (!(await isVaultPresent()) || !(await isUnlocked())) return {};
  const v = await readVault();
  return v.teamMembers ?? {};
}

async function writeCache(cache: TeamCache): Promise<void> {
  await writeVault({ teamMembers: cache });
}

export async function getTeamMemberCache(): Promise<TeamCache> {
  return readCache();
}

async function fetchMembersFromGitHub(
  pat: string,
  org: string,
  slug: string
): Promise<string[]> {
  const logins: string[] = [];
  let page = 1;

  while (true) {
    const url = `https://api.github.com/orgs/${encodeURIComponent(org)}/teams/${encodeURIComponent(slug)}/members?per_page=100&page=${page}`;
    const res = await fetch(url, {
      headers: {
        Authorization: `token ${pat}`,
        Accept: "application/vnd.github+json",
      },
    });

    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        throw new Error("Missing read:org scope on token");
      }
      if (res.status === 404) {
        throw new Error("Team not found or no access");
      }
      throw new Error(`Fetch failed: ${res.status}`);
    }

    const data = (await res.json()) as Array<{ login: string }>;
    for (const member of data) logins.push(member.login);

    if (data.length < 100) break;
    page++;
  }

  return logins;
}

export async function resolveTeamMembers(
  pat: string,
  teams: string[],
  options: { forceRefresh?: boolean } = {}
): Promise<{ members: Record<string, string[]>; errors: Record<string, string> }> {
  const cache = await readCache();
  const now = Date.now();
  const members: Record<string, string[]> = {};
  const errors: Record<string, string> = {};
  let cacheUpdated = false;

  await Promise.all(
    teams.map(async (team) => {
      const parts = team.split("/");
      if (parts.length !== 2) {
        errors[team] = "Invalid format — use org/team-slug";
        return;
      }
      const [org, slug] = parts;

      const entry = cache[team];
      const isStale = !entry || now - entry.fetchedAt > TTL_MS;

      if (!isStale && !options.forceRefresh) {
        members[team] = entry.logins;
        return;
      }

      try {
        const logins = await fetchMembersFromGitHub(pat, org, slug);
        cache[team] = { logins, fetchedAt: now };
        members[team] = logins;
        cacheUpdated = true;
      } catch (err) {
        errors[team] = err instanceof Error ? err.message : String(err);
        if (entry) members[team] = entry.logins;
      }
    })
  );

  if (cacheUpdated) await writeCache(cache);

  return { members, errors };
}
