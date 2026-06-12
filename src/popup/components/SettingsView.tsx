import { useState, useEffect, useRef } from "react";
import type { Settings } from "../../lib/types";
import { DEFAULT_SETTINGS } from "../../lib/types";
import { getSettings, saveSettings, setAuthenticatedUser, getCachedData } from "../../lib/storage";
import { clearPat, encryptPat, getSessionPat } from "../../lib/vault";
import { getGraphqlClient } from "../../lib/github";
import { validateTokenScopes } from "../../lib/queries";
import type { CachedData } from "../../lib/types";
import { getTeamMemberCache } from "../../lib/teamMembers";
import type { TeamCache } from "../../lib/teamMembers";
import { browser } from "../../lib/browser";

function TagList({
  label,
  description,
  placeholder,
  items,
  onAdd,
  onRemove,
}: {
  label: string;
  description?: string;
  placeholder: string;
  items: string[];
  onAdd: (v: string) => void;
  onRemove: (v: string) => void;
}) {
  const [input, setInput] = useState("");

  function submit() {
    const val = input.trim();
    if (!val || items.includes(val)) return;
    onAdd(val);
    setInput("");
  }

  return (
    <div>
      <label className="block text-sm font-medium text-[var(--text-primary)] mb-0.5">{label}</label>
      {description && <p className="text-xs text-[var(--text-secondary)] mb-1.5">{description}</p>}
      <div className="flex gap-2 mb-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder={placeholder}
          className="flex-1 bg-[var(--bg-canvas)] border border-[var(--border-default)] rounded-md px-3 py-1.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-placeholder)] focus:outline-none focus:border-[var(--accent-blue)]"
        />
        <button
          onClick={submit}
          className="px-3 py-1.5 bg-[var(--btn-primary)] hover:bg-[var(--btn-primary-hover)] text-white text-sm rounded-md transition-colors"
        >
          Add
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {items.map((item) => (
          <span
            key={item}
            className="inline-flex items-center gap-1 bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded px-2 py-0.5 text-sm text-[var(--text-primary)]"
          >
            {item}
            <button
              onClick={() => onRemove(item)}
              className="text-[var(--text-secondary)] hover:text-[var(--danger)] ml-0.5 leading-none"
            >
              ×
            </button>
          </span>
        ))}
      </div>
    </div>
  );
}

function NumberStepper({
  value,
  min,
  max,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const dec = () => onChange(clamp(value - 1));
  const inc = () => onChange(clamp(value + 1));
  const btn =
    "w-7 h-7 flex items-center justify-center rounded-md border border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--text-secondary)] disabled:opacity-40 disabled:cursor-not-allowed leading-none";
  return (
    <div className="inline-flex items-center gap-1">
      <button type="button" onClick={dec} disabled={value <= min} className={btn} aria-label="Decrease">
        −
      </button>
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(clamp(n));
        }}
        className="no-spinner w-12 bg-[var(--bg-canvas)] border border-[var(--border-default)] rounded-md px-2 py-1 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-blue)] text-center tabular-nums"
      />
      <button type="button" onClick={inc} disabled={value >= max} className={btn} aria-label="Increase">
        +
      </button>
    </div>
  );
}

function Toggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-start gap-3 cursor-pointer select-none">
      <div className="relative mt-0.5 flex-shrink-0">
        <input
          type="checkbox"
          className="sr-only"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />
        <div
          className={`w-8 h-4 rounded-full transition-colors ${checked ? "bg-[var(--btn-primary)]" : "bg-[var(--border-default)]"}`}
        />
        <div
          className={`absolute top-0.5 left-0.5 w-3 h-3 rounded-full bg-white transition-transform ${checked ? "translate-x-4" : "translate-x-0"}`}
        />
      </div>
      <div>
        <span className="text-sm text-[var(--text-primary)]">{label}</span>
        {description && <p className="text-xs text-[var(--text-secondary)] mt-0.5">{description}</p>}
      </div>
    </label>
  );
}

const FG_TOKEN_URL =
  "https://github.com/settings/personal-access-tokens/new?description=PR%20Tracker";
const CLASSIC_TOKEN_URL =
  "https://github.com/settings/tokens/new?scopes=repo,read:org&description=PR%20Tracker";

export default function SettingsView() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [pendingPat, setPendingPat] = useState("");
  const [pendingPassword, setPendingPassword] = useState("");
  const [testStatus, setTestStatus] = useState<"idle" | "loading" | "ok" | "error">("idle");
  const [testMessage, setTestMessage] = useState("");
  const [cachedData, setCachedData] = useState<CachedData | null>(null);
  const [teamCache, setTeamCache] = useState<TeamCache>({});
  const [refreshingTeams, setRefreshingTeams] = useState(false);
  const [showAllHidden, setShowAllHidden] = useState(false);
  const [cleaningUp, setCleaningUp] = useState(false);
  const [cleanupMessage, setCleanupMessage] = useState<string | null>(null);
  const initialLoad = useRef(true);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hasToken = !!settings.pat;
  const supportsSidebar = typeof chrome !== "undefined" && !!chrome.sidePanel;

  useEffect(() => {
    getSettings().then(async (s) => {
      // Backfill tokenKind for tokens saved before this field existed
      const sessionPat = await getSessionPat();
      if (sessionPat && !s.tokenKind) {
        try {
          const res = await fetch("https://api.github.com/user", {
            headers: { Authorization: `Bearer ${sessionPat}`, Accept: "application/vnd.github+json" },
          });
          if (res.ok) {
            const kind = res.headers.get("x-oauth-scopes") !== null ? "classic" : "fine-grained";
            const updated = { ...s, tokenKind: kind } as typeof s;
            await saveSettings(updated);
            setSettings(updated);
            requestAnimationFrame(() => { initialLoad.current = false; });
            return;
          }
        } catch {
          // ignore — leave tokenKind empty, no banner
        }
      }
      setSettings(s);
      // allow auto-save effect to run after the initial load completes
      requestAnimationFrame(() => {
        initialLoad.current = false;
      });
    });
    getCachedData().then(setCachedData);
    getTeamMemberCache().then(setTeamCache);

    const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== "local") return;
      if (changes.cachedData) {
        getCachedData().then((d) => {
          setCachedData(d);
          setRefreshingTeams(false);
        });
      }
      if (changes.teamMembers) {
        getTeamMemberCache().then(setTeamCache);
      }
    };
    browser.storage.onChanged.addListener(listener);
    return () => browser.storage.onChanged.removeListener(listener);
  }, []);

  // Auto-save settings, debounced
  useEffect(() => {
    if (initialLoad.current) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      saveSettings(settings);
    }, 300);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [settings]);

  async function handleSaveToken() {
    const token = pendingPat.trim();
    const password = pendingPassword;
    if (!token || !password) return;
    setTestStatus("loading");
    setTestMessage("");
    try {
      const client = getGraphqlClient(token);
      const data = await client<{ viewer: { login: string } }>(
        `query { viewer { login } }`
      );
      const scopeCheck = await validateTokenScopes(token);
      if (!scopeCheck.ok) {
        setTestStatus("error");
        setTestMessage(scopeCheck.reason);
        return;
      }
      await encryptPat(token, password);
      await setAuthenticatedUser(data.viewer.login);
      const next = { ...settings, pat: token, tokenKind: scopeCheck.tokenKind };
      await saveSettings(next);
      setSettings(next);
      setPendingPat("");
      setPendingPassword("");
      setTestStatus("ok");
      setTestMessage(`Authenticated as @${data.viewer.login}`);
    } catch (err) {
      setTestStatus("error");
      setTestMessage(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleRemoveToken() {
    await clearPat();
    const next = { ...settings, pat: "", tokenKind: "" as const };
    await saveSettings(next);
    setSettings(next);
    setTestStatus("idle");
    setTestMessage("");
  }

  function updateField<K extends keyof Settings>(key: K, value: Settings[K]) {
    setSettings((s) => ({ ...s, [key]: value }));
  }

  type StringListKey =
    | "teammates"
    | "teams"
    | "authorTeams"
    | "sourceRepos"
    | "sourceOrgs"
    | "orgs"
    | "repos"
    | "scopeTeams"
    | "scopeAuthors"
    | "ignoredRepos"
    | "ignoredAuthors";

  function addToList(key: StringListKey, value: string) {
    updateField(key, [...(settings[key] as string[]), value]);
  }

  function removeFromList(key: StringListKey, value: string) {
    updateField(key, (settings[key] as string[]).filter((v) => v !== value));
  }

  function removeIgnoredPR(id: number) {
    updateField("ignoredPRs", (settings.ignoredPRs ?? []).filter((v) => v.id !== id));
  }

  async function cleanupClosedHidden() {
    const list = settings.ignoredPRs ?? [];
    if (list.length === 0 || !settings.pat) return;
    setCleaningUp(true);
    setCleanupMessage(null);
    try {
      const client = getGraphqlClient(settings.pat);
      const ids = list.map((p) => p.nodeId);
      const survivors = new Map<number, typeof list[number]>();
      const BATCH = 100;
      for (let i = 0; i < ids.length; i += BATCH) {
        const batch = ids.slice(i, i + BATCH);
        const data = await client<{
          nodes: Array<
            | { __typename: "PullRequest"; databaseId: number | null; state: string; title: string }
            | null
          >;
        }>(
          `query($ids: [ID!]!) {
            nodes(ids: $ids) {
              __typename
              ... on PullRequest { databaseId state title }
            }
          }`,
          { ids: batch }
        );
        const sourceBatch = list.slice(i, i + BATCH);
        data.nodes.forEach((n, idx) => {
          const original = sourceBatch[idx];
          if (!n || n.__typename !== "PullRequest" || n.databaseId == null) return;
          if (n.state !== "OPEN") return;
          survivors.set(original.id, { ...original, title: n.title });
        });
      }
      const next = list.filter((p) => survivors.has(p.id)).map((p) => survivors.get(p.id)!);
      const removed = list.length - next.length;
      updateField("ignoredPRs", next);
      setCleanupMessage(removed === 0 ? "All hidden PRs are still open." : `Removed ${removed} closed PR${removed === 1 ? "" : "s"}.`);
    } catch (err) {
      setCleanupMessage(`Cleanup failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setCleaningUp(false);
    }
  }

  const hasAnySources =
    settings.includeReviewRequestedMe !== false ||
    settings.includeOwnPRs ||
    settings.teammates.length > 0 ||
    settings.teams.length > 0 ||
    (settings.authorTeams ?? []).length > 0 ||
    (settings.sourceRepos ?? []).length > 0 ||
    (settings.sourceOrgs ?? []).length > 0;

  const hasAnyScope =
    settings.orgs.length > 0 ||
    settings.repos.length > 0 ||
    (settings.scopeTeams ?? []).length > 0 ||
    (settings.scopeAuthors ?? []).length > 0;

  const authSection = (
      <div className="bg-[var(--bg-elevated)] border border-[var(--bg-subtle)] rounded-lg p-3 flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">GitHub Authentication</h2>

        {hasToken ? (
          <div className="flex flex-col gap-2">
            {settings.tokenKind === "classic" && (
              <div className="flex gap-2 bg-[var(--warning-bg,#fff8e1)] border border-[var(--warning,#f9a825)] rounded-md px-3 py-2 text-xs text-[var(--text-primary)]">
                <span className="mt-0.5 shrink-0">⚠</span>
                <span>
                  You&rsquo;re using a <strong>classic personal access token</strong>. Classic tokens grant broad write access this extension doesn&rsquo;t need.{" "}
                  <a
                    href={FG_TOKEN_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline text-[var(--accent-blue-link)]"
                  >
                    Switch to a fine-grained token
                  </a>{" "}
                  for better security.
                </span>
              </div>
            )}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-[var(--success)] text-sm">●</span>
                <span className="text-[var(--text-primary)] text-sm">
                  Token configured
                  {testMessage && testStatus === "ok" && (
                    <span className="text-[var(--text-secondary)]"> · {testMessage}</span>
                  )}
                </span>
              </div>
              <button
                onClick={handleRemoveToken}
                className="px-3 py-1.5 border border-[var(--danger)] text-[var(--danger)] hover:bg-[var(--danger-bg)] rounded-md text-sm transition-colors"
              >
                Remove token
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-2">
              <div>
                <p className="text-xs font-medium text-[var(--text-primary)] mb-1">Fine-grained token <span className="text-[var(--success)] font-normal">(recommended)</span></p>
                <p className="text-xs text-[var(--text-secondary)] mb-1.5">
                  Required repository permissions:{" "}
                  <code className="text-[var(--accent-blue-link)]">Actions</code>,{" "}
                  <code className="text-[var(--accent-blue-link)]">Commit statuses</code>,{" "}
                  <code className="text-[var(--accent-blue-link)]">Contents</code>,{" "}
                  <code className="text-[var(--accent-blue-link)]">Metadata</code>,{" "}
                  <code className="text-[var(--accent-blue-link)]">Pull requests</code>{" "}
                  — all Read. If using team features, also{" "}
                  <code className="text-[var(--accent-blue-link)]">Members</code> (org permission, Read).
                </p>
                <a
                  href={FG_TOKEN_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--btn-primary)] hover:bg-[var(--btn-primary-hover)] text-white text-sm rounded-md transition-colors"
                >
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
                    <path d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z" />
                  </svg>
                  Create fine-grained token
                </a>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Or use a{" "}
                <a
                  href={CLASSIC_TOKEN_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  classic token
                </a>{" "}
                (scopes: <code>repo</code>, <code>read:org</code> — grants broader access than needed).
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <input
                type="password"
                value={pendingPat}
                onChange={(e) => setPendingPat(e.target.value)}
                placeholder="Paste token here…"
                className="bg-[var(--bg-canvas)] border border-[var(--border-default)] rounded-md px-3 py-1.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-placeholder)] focus:outline-none focus:border-[var(--accent-blue)]"
              />
              <input
                type="password"
                value={pendingPassword}
                onChange={(e) => setPendingPassword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSaveToken()}
                placeholder="Password to encrypt token"
                className="bg-[var(--bg-canvas)] border border-[var(--border-default)] rounded-md px-3 py-1.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-placeholder)] focus:outline-none focus:border-[var(--accent-blue)]"
              />
              <button
                onClick={handleSaveToken}
                disabled={!pendingPat.trim() || !pendingPassword || testStatus === "loading"}
                className="px-3 py-1.5 bg-[var(--btn-primary)] hover:bg-[var(--btn-primary-hover)] text-white text-sm rounded-md disabled:opacity-50 transition-colors"
              >
                {testStatus === "loading" ? "Saving…" : "Save"}
              </button>
            </div>
            {testMessage && (
              <p className={`text-xs ${testStatus === "ok" ? "text-[var(--success)]" : "text-[var(--danger)]"}`}>
                {testMessage}
              </p>
            )}
          </div>
        )}
      </div>
  );

  const sourcesSection = (
      <div className="bg-[var(--bg-elevated)] border border-[var(--bg-subtle)] rounded-lg p-3 flex flex-col gap-4">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Sources</h2>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            A PR is included if it matches <em>any</em> source. Leave all off to include everything in the scope below.
          </p>
        </div>

        <div className="flex flex-col gap-3">
          <Toggle
            label="My review is requested"
            checked={settings.includeReviewRequestedMe !== false}
            onChange={(v) => updateField("includeReviewRequestedMe", v)}
          />
          <Toggle
            label="My own open PRs"
            description="PRs you authored (author:@me)"
            checked={!!settings.includeOwnPRs}
            onChange={(v) => updateField("includeOwnPRs", v)}
          />
        </div>

        <TagList
          label="Authored by"
          description="Include PRs authored by these teammates"
          placeholder="github-username"
          items={settings.teammates}
          onAdd={(v) => addToList("teammates", v)}
          onRemove={(v) => removeFromList("teammates", v)}
        />

        <div className="flex flex-col gap-1.5">
          <TagList
            label="Authored by team"
            description="Include PRs by any member of this team (requires read:org)"
            placeholder="org/team-slug"
            items={settings.authorTeams ?? []}
            onAdd={(v) => addToList("authorTeams", v)}
            onRemove={(v) => removeFromList("authorTeams", v)}
          />
          {(settings.authorTeams ?? []).length > 0 && (
            <div className="flex flex-col gap-1">
              <button
                onClick={() => {
                  setRefreshingTeams(true);
                  browser.runtime.sendMessage({ type: "REFRESH_TEAM_MEMBERS" });
                }}
                disabled={refreshingTeams}
                className="self-start px-2 py-1 text-xs border border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-muted)] rounded-md transition-colors disabled:opacity-50"
                title="Refresh team membership (cached 24h)"
              >
                {refreshingTeams ? "Refreshing…" : "Refresh members"}
              </button>
              {(settings.authorTeams ?? []).map((team) => {
                const entry = teamCache[team];
                const err = cachedData?.teamErrors?.[team];
                if (err) {
                  return (
                    <p key={team} className="text-xs text-[var(--danger)]">
                      <span className="font-medium">{team}:</span> {err}
                    </p>
                  );
                }
                if (entry) {
                  return (
                    <p key={team} className="text-xs text-[var(--text-secondary)]">
                      <span className="font-medium">{team}:</span> {entry.logins.length} member{entry.logins.length !== 1 ? "s" : ""} resolved
                    </p>
                  );
                }
                return (
                  <p key={team} className="text-xs text-[var(--text-secondary)]">
                    <span className="font-medium">{team}:</span> not yet resolved — click Refresh members
                  </p>
                );
              })}
            </div>
          )}
        </div>

        <TagList
          label="Team review requested"
          description="Include PRs where this team is a reviewer"
          placeholder="org/team-slug"
          items={settings.teams}
          onAdd={(v) => addToList("teams", v)}
          onRemove={(v) => removeFromList("teams", v)}
        />

        <TagList
          label="Repositories (all PRs)"
          description="Include every open PR from these repos"
          placeholder="owner/repo"
          items={settings.sourceRepos ?? []}
          onAdd={(v) => addToList("sourceRepos", v)}
          onRemove={(v) => removeFromList("sourceRepos", v)}
        />

        <TagList
          label="Organizations (all PRs)"
          description="Include every open PR from these orgs (can be very noisy)"
          placeholder="org-name"
          items={settings.sourceOrgs ?? []}
          onAdd={(v) => addToList("sourceOrgs", v)}
          onRemove={(v) => removeFromList("sourceOrgs", v)}
        />

        {!hasAnySources && (
          <p className="text-xs text-[var(--text-secondary)] italic">
            No sources active — all PRs within the scope below will be shown.
          </p>
        )}
      </div>
  );

  const scopeSection = (
      <div className="bg-[var(--bg-elevated)] border border-[var(--bg-subtle)] rounded-lg p-3 flex flex-col gap-4">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Scope</h2>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Narrow results to PRs matching <em>any</em> scope entry. Leave empty to search everywhere. Sources AND scope both apply.
          </p>
        </div>

        <TagList
          label="Organizations"
          description="Only show PRs in these orgs (org:name)"
          placeholder="org-name"
          items={settings.orgs}
          onAdd={(v) => addToList("orgs", v)}
          onRemove={(v) => removeFromList("orgs", v)}
        />

        <TagList
          label="Repositories"
          description="Only show PRs in these repos (owner/repo)"
          placeholder="owner/repo"
          items={settings.repos}
          onAdd={(v) => addToList("repos", v)}
          onRemove={(v) => removeFromList("repos", v)}
        />

        <TagList
          label="Teams as scope"
          description="Only show PRs where this team is also a reviewer"
          placeholder="org/team-slug"
          items={settings.scopeTeams ?? []}
          onAdd={(v) => addToList("scopeTeams", v)}
          onRemove={(v) => removeFromList("scopeTeams", v)}
        />

        <TagList
          label="Authors as scope"
          description="Only show PRs authored by these users"
          placeholder="github-username"
          items={settings.scopeAuthors ?? []}
          onAdd={(v) => addToList("scopeAuthors", v)}
          onRemove={(v) => removeFromList("scopeAuthors", v)}
        />

        {!hasAnyScope && (
          <p className="text-xs text-[var(--text-secondary)] italic">
            No scope set — results come from all orgs and repos.
          </p>
        )}
      </div>
  );

  const hiddenSection = (
      <div className="bg-[var(--bg-elevated)] border border-[var(--bg-subtle)] rounded-lg p-3 flex flex-col gap-4">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Always hidden</h2>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            These are always excluded, regardless of sources or scope.
          </p>
        </div>

        <TagList
          label="Ignored repositories"
          placeholder="owner/repo"
          items={settings.ignoredRepos ?? []}
          onAdd={(v) => addToList("ignoredRepos", v)}
          onRemove={(v) => removeFromList("ignoredRepos", v)}
        />

        <TagList
          label="Ignored authors"
          description="Hide all PRs from these users (useful for bots)"
          placeholder="github-username or bot[bot]"
          items={settings.ignoredAuthors ?? []}
          onAdd={(v) => addToList("ignoredAuthors", v)}
          onRemove={(v) => removeFromList("ignoredAuthors", v)}
        />

        {(settings.ignoredPRs ?? []).length > 0 && (() => {
          const all = [...(settings.ignoredPRs ?? [])].reverse(); // newest first
          const VISIBLE = 5;
          const visible = showAllHidden ? all : all.slice(0, VISIBLE);
          const hiddenCount = all.length - visible.length;
          return (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-sm font-medium text-[var(--text-primary)]">
                  Hidden PRs <span className="text-[var(--text-secondary)] font-normal">({all.length})</span>
                </label>
                <button
                  onClick={cleanupClosedHidden}
                  disabled={cleaningUp || !settings.pat}
                  className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
                  title="Remove entries for PRs that are merged or closed"
                >
                  {cleaningUp ? "Cleaning…" : "Cleanup closed"}
                </button>
              </div>
              {cleanupMessage && (
                <p className="text-xs text-[var(--text-secondary)] mb-1.5">{cleanupMessage}</p>
              )}
              <div className="flex flex-col gap-1">
                {visible.map((entry) => {
                  const pr = cachedData?.prs.find((p) => p.id === entry.id);
                  const label = `${entry.repo}#${entry.number} — ${pr?.title ?? entry.title}`;
                  return (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-2 bg-[var(--bg-canvas)] border border-[var(--border-default)] rounded px-2 py-1"
                    >
                      <span className="text-xs text-[var(--text-secondary)] truncate">{label}</span>
                      <button
                        onClick={() => removeIgnoredPR(entry.id)}
                        className="text-[var(--text-secondary)] hover:text-[var(--danger)] flex-shrink-0 leading-none"
                      >
                        ×
                      </button>
                    </div>
                  );
                })}
              </div>
              {hiddenCount > 0 && (
                <button
                  onClick={() => setShowAllHidden(true)}
                  className="mt-1.5 text-xs text-[var(--accent-blue)] hover:underline"
                >
                  Show all ({all.length})
                </button>
              )}
              {showAllHidden && all.length > VISIBLE && (
                <button
                  onClick={() => setShowAllHidden(false)}
                  className="mt-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  Show less
                </button>
              )}
            </div>
          );
        })()}
      </div>
  );

  const displaySection = (
      <div className="bg-[var(--bg-elevated)] border border-[var(--bg-subtle)] rounded-lg p-3 flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">Display</h2>
        <div>
          <label className="block text-xs text-[var(--text-secondary)] mb-1.5">Mode</label>
          <div className="flex items-center gap-2">
            <button
              onClick={() => updateField("displayMode", "popup")}
              className={`flex-1 px-3 py-1.5 text-sm rounded-md border transition-colors ${
                (settings.displayMode ?? "popup") === "popup"
                  ? "bg-[var(--accent-blue)]/10 border-[var(--accent-blue)] text-[var(--accent-blue)]"
                  : "bg-transparent border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Popup
            </button>
            {supportsSidebar && (
              <button
                onClick={() => updateField("displayMode", "sidebar")}
                className={`flex-1 px-3 py-1.5 text-sm rounded-md border transition-colors ${
                  settings.displayMode === "sidebar"
                    ? "bg-[var(--accent-blue)]/10 border-[var(--accent-blue)] text-[var(--accent-blue)]"
                    : "bg-transparent border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                Sidebar
              </button>
            )}
          </div>
        </div>
        <div>
          <label className="block text-xs text-[var(--text-secondary)] mb-1.5">Theme</label>
          <div className="flex items-center gap-2">
            {(["auto", "dark", "light"] as const).map((t) => {
              const active = (settings.theme ?? "auto") === t;
              return (
                <button
                  key={t}
                  onClick={() => updateField("theme", t)}
                  className={`flex-1 px-3 py-1.5 text-sm rounded-md border transition-colors capitalize ${
                    active
                      ? "bg-[var(--accent-blue)]/10 border-[var(--accent-blue)] text-[var(--accent-blue)]"
                      : "bg-transparent border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {t}
                </button>
              );
            })}
          </div>
        </div>
        <Toggle
          label="Disable toolbar badge"
          description="Hide the action count on the extension's toolbar icon."
          checked={!!settings.disableToolbarBadge}
          onChange={(v) => updateField("disableToolbarBadge", v)}
        />
      </div>
  );

  const refreshSection = (
      <div className="bg-[var(--bg-elevated)] border border-[var(--bg-subtle)] rounded-lg p-3 flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">Refresh &amp; Filters</h2>
        <div className="flex items-center gap-3">
          <label className="text-sm text-[var(--text-primary)]">Refresh every</label>
          <NumberStepper
            value={settings.refreshIntervalMinutes}
            min={1}
            max={60}
            onChange={(v) => updateField("refreshIntervalMinutes", v)}
          />
          <label className="text-sm text-[var(--text-primary)]">minute(s)</label>
        </div>
        <div className="flex items-center gap-3">
          <label className="text-sm text-[var(--text-primary)]">Hide PRs not updated in</label>
          <NumberStepper
            value={settings.freshnessFilterDays}
            min={1}
            max={365}
            onChange={(v) => updateField("freshnessFilterDays", v)}
          />
          <label className="text-sm text-[var(--text-primary)]">day(s)</label>
        </div>
      </div>
  );

  return (
    <div className="p-3 flex flex-col gap-4">
      {displaySection}
      {hasToken && refreshSection}
      {hasToken && sourcesSection}
      {hasToken && scopeSection}
      {hasToken && hiddenSection}
      {authSection}
    </div>
  );
}
