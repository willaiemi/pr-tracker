import { useState, useEffect, useRef } from "react";
import type { Settings } from "../../lib/types";
import { DEFAULT_SETTINGS } from "../../lib/types";
import { getSettings, saveSettings, setAuthenticatedUser, getCachedData, getAuthenticatedUser } from "../../lib/storage";
import { getGraphqlClient } from "../../lib/github";
import { buildQueryPreview } from "../../lib/queries";
import type { CachedData } from "../../lib/types";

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

const TOKEN_URL =
  "https://github.com/settings/tokens/new?scopes=repo,read:org&description=PR%20Tracker";

export default function SettingsView() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [pendingPat, setPendingPat] = useState("");
  const [testStatus, setTestStatus] = useState<"idle" | "loading" | "ok" | "error">("idle");
  const [testMessage, setTestMessage] = useState("");
  const [cachedData, setCachedData] = useState<CachedData | null>(null);
  const [myLogin, setMyLogin] = useState("");
  const initialLoad = useRef(true);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hasToken = !!settings.pat;

  useEffect(() => {
    getSettings().then((s) => {
      setSettings(s);
      // allow auto-save effect to run after the initial load completes
      requestAnimationFrame(() => {
        initialLoad.current = false;
      });
    });
    getCachedData().then(setCachedData);
    getAuthenticatedUser().then((l) => setMyLogin(l ?? ""));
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
    if (!token) return;
    setTestStatus("loading");
    setTestMessage("");
    try {
      const client = getGraphqlClient(token);
      const data = await client<{ viewer: { login: string } }>(
        `query { viewer { login } }`
      );
      await setAuthenticatedUser(data.viewer.login);
      const next = { ...settings, pat: token };
      await saveSettings(next);
      setSettings(next);
      setPendingPat("");
      setTestStatus("ok");
      setTestMessage(`Authenticated as @${data.viewer.login}`);
    } catch (err) {
      setTestStatus("error");
      setTestMessage(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleRemoveToken() {
    const next = { ...settings, pat: "" };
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
    updateField("ignoredPRs", (settings.ignoredPRs ?? []).filter((v) => v !== id));
  }

  const hasAnySources =
    settings.includeReviewRequestedMe !== false ||
    settings.includeOwnPRs ||
    settings.teammates.length > 0 ||
    settings.teams.length > 0 ||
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
        ) : (
          <div className="flex flex-col gap-3">
            <div>
              <p className="text-xs text-[var(--text-secondary)] mb-2">
                Required scopes:{" "}
                <code className="text-[var(--accent-blue-link)]">repo</code>,{" "}
                <code className="text-[var(--accent-blue-link)]">read:org</code>
              </p>
              <a
                href={TOKEN_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--btn-primary)] hover:bg-[var(--btn-primary-hover)] text-white text-sm rounded-md transition-colors"
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
                  <path d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z" />
                </svg>
                Create token on GitHub
              </a>
            </div>
            <div className="flex gap-2">
              <input
                type="password"
                value={pendingPat}
                onChange={(e) => setPendingPat(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSaveToken()}
                placeholder="Paste token here…"
                className="flex-1 bg-[var(--bg-canvas)] border border-[var(--border-default)] rounded-md px-3 py-1.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-placeholder)] focus:outline-none focus:border-[var(--accent-blue)]"
              />
              <button
                onClick={handleSaveToken}
                disabled={!pendingPat.trim() || testStatus === "loading"}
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

        {(settings.ignoredPRs ?? []).length > 0 && (
          <div>
            <label className="block text-sm font-medium text-[var(--text-primary)] mb-1.5">Hidden PRs</label>
            <div className="flex flex-col gap-1">
              {(settings.ignoredPRs ?? []).map((id) => {
                const pr = cachedData?.prs.find((p) => p.id === id);
                const label = pr ? `${pr.repo}#${pr.number} — ${pr.title}` : `PR #${id}`;
                return (
                  <div
                    key={id}
                    className="flex items-center justify-between gap-2 bg-[var(--bg-canvas)] border border-[var(--border-default)] rounded px-2 py-1"
                  >
                    <span className="text-xs text-[var(--text-secondary)] truncate">{label}</span>
                    <button
                      onClick={() => removeIgnoredPR(id)}
                      className="text-[var(--text-secondary)] hover:text-[var(--danger)] flex-shrink-0 leading-none"
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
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
      </div>
  );

  const refreshSection = (
      <div className="bg-[var(--bg-elevated)] border border-[var(--bg-subtle)] rounded-lg p-3 flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">Refresh &amp; Filters</h2>
        <div className="flex items-center gap-3">
          <label className="text-sm text-[var(--text-primary)]">Refresh every</label>
          <input
            type="number"
            min={1}
            max={60}
            value={settings.refreshIntervalMinutes}
            onChange={(e) =>
              updateField("refreshIntervalMinutes", Math.max(1, Number(e.target.value)))
            }
            className="w-16 bg-[var(--bg-canvas)] border border-[var(--border-default)] rounded-md px-2 py-1.5 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-blue)] text-center"
          />
          <label className="text-sm text-[var(--text-primary)]">minute(s)</label>
        </div>
        <div className="flex items-center gap-3">
          <label className="text-sm text-[var(--text-primary)]">Hide PRs not updated in</label>
          <input
            type="number"
            min={1}
            max={365}
            value={settings.freshnessFilterDays}
            onChange={(e) =>
              updateField("freshnessFilterDays", Math.max(1, Number(e.target.value)))
            }
            className="w-16 bg-[var(--bg-canvas)] border border-[var(--border-default)] rounded-md px-2 py-1.5 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-blue)] text-center"
          />
          <label className="text-sm text-[var(--text-primary)]">day(s)</label>
        </div>
      </div>
  );

  const queries = buildQueryPreview(settings, myLogin);
  const debugSection = (
    <div className="bg-[var(--warning-bg)] border border-[var(--warning)] rounded-lg p-3 flex flex-col gap-3">
      <h2 className="text-sm font-semibold text-[var(--warning)]">Debug</h2>
      <Toggle
        label="Disable enrichment (skip per-PR API calls)"
        description="Search queries still run, but no pulls.get / reviews / checks calls. Use while iterating on filter settings to avoid rate limits. CI, review state, +/- diff, draft, etc. will be empty until re-enabled."
        checked={!!settings.debugDisableEnrichment}
        onChange={(v) => updateField("debugDisableEnrichment", v)}
      />
      <div>
        <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
          Active GitHub queries ({queries.length})
        </label>
        <p className="text-xs text-[var(--text-secondary)] mb-1.5">
          Each line is a separate search call. Results are unioned and deduped. If you see queries you didn't expect, check your toggles and source/scope lists.
        </p>
        {queries.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)] italic">No queries — add a source or scope.</p>
        ) : (
          <div className="flex flex-col gap-1">
            {queries.map((q, i) => (
              <code
                key={i}
                className="text-[10px] bg-[var(--bg-canvas)] border border-[var(--border-default)] rounded px-2 py-1 text-[var(--text-primary)] font-mono break-all"
              >
                {q}
              </code>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="p-3 flex flex-col gap-4">
      {debugSection}
      {displaySection}
      {hasToken && refreshSection}
      {hasToken && sourcesSection}
      {hasToken && scopeSection}
      {hasToken && hiddenSection}
      {authSection}
    </div>
  );
}
