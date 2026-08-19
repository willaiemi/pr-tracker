import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getCachedData, getSettings, saveSettings, setAuthenticatedUser } from "../lib/storage";
import { needsAction, validateTokenScopes } from "../lib/queries";
import { DEFAULT_SETTINGS } from "../lib/types";
import { browser } from "../lib/browser";
import type { PRData, Settings } from "../lib/types";
import { isVaultPresent, isUnlocked, encryptPat, migrateLegacyVault } from "../lib/vault";
import { getGraphqlClient } from "../lib/github";
import PRRow from "./components/PRRow";
import SettingsView from "./components/SettingsView";
import UnlockScreen from "./components/UnlockScreen";
import WatchPRModal from "./WatchPRModal";

type VaultState = "loading" | "missing" | "locked" | "unlocked";

export default function App() {
  const [vaultState, setVaultState] = useState<VaultState>("loading");

  useEffect(() => {
    async function check() {
      await migrateLegacyVault();
      const present = await isVaultPresent();
      if (!present) {
        setVaultState("missing");
        return;
      }
      const unlocked = await isUnlocked();
      setVaultState(unlocked ? "unlocked" : "locked");
    }
    check();
    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string,
    ) => {
      if (area === "local" && changes.encryptedPat) check();
      if (area === "session" && changes.pat) check();
    };
    browser.storage.onChanged.addListener(listener);
    return () => browser.storage.onChanged.removeListener(listener);
  }, []);

  if (vaultState === "loading") {
    return (
      <div className="flex items-center justify-center min-h-[400px] text-[var(--text-secondary)] text-sm">
        Loading…
      </div>
    );
  }
  if (vaultState === "locked") return <UnlockScreen />;

  return <UnlockedApp vaultMissing={vaultState === "missing"} />;
}

const FG_TOKEN_URL = "https://github.com/settings/personal-access-tokens/new?description=PR%20Tracker";
const CLASSIC_TOKEN_URL = "https://github.com/settings/tokens/new?scopes=repo,read:org&description=PR%20Tracker";

function ConnectGitHub({
  vaultMissing,
  settings,
  onConnected,
}: {
  vaultMissing: boolean;
  settings: Settings;
  onConnected: (s: Settings) => void;
}) {
  const [pat, setPat] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [error, setError] = useState("");

  const passwordOk = !vaultMissing || (password.length >= 8 && password === confirm);
  const canSave = !!pat.trim() && passwordOk && status !== "loading";

  async function handleSave() {
    if (!canSave) return;
    const token = pat.trim();
    setStatus("loading");
    setError("");
    try {
      const client = getGraphqlClient(token);
      const gqlData = await client<{ viewer: { login: string } }>(`query { viewer { login } }`);
      const check = await validateTokenScopes(token);
      if (!check.ok) {
        setStatus("error");
        setError(check.reason);
        return;
      }
      const next = { ...settings, pat: token, tokenKind: check.tokenKind };
      if (vaultMissing) {
        await encryptPat(token, password);
      }
      await setAuthenticatedUser(gqlData.viewer.login);
      await saveSettings(next);
      onConnected(next);
      browser.runtime.sendMessage({ type: "REFRESH" });
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div className="flex flex-col gap-4 px-5 py-8">
      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">Connect to GitHub</h2>
        <p className="text-xs text-[var(--text-secondary)]">
          Add a personal access token to start tracking pull requests.
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <p className="text-xs font-medium text-[var(--text-primary)]">
          Fine-grained token{" "}
          <span className="text-[var(--success)] font-normal">(recommended)</span>
        </p>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          Required repository permissions:{" "}
          <code className="text-[var(--accent-blue-link)]">Actions</code>,{" "}
          <code className="text-[var(--accent-blue-link)]">Commit statuses</code>,{" "}
          <code className="text-[var(--accent-blue-link)]">Contents</code>,{" "}
          <code className="text-[var(--accent-blue-link)]">Metadata</code>,{" "}
          <code className="text-[var(--accent-blue-link)]">Pull requests</code> — all Read.
          If using team features, also{" "}
          <code className="text-[var(--accent-blue-link)]">Members</code> (org permission, Read).
        </p>
        <a
          href={FG_TOKEN_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--btn-primary)] hover:bg-[var(--btn-primary-hover)] text-white text-sm rounded-md transition-colors"
        >
          <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor">
            <path d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z" />
          </svg>
          Create fine-grained token
        </a>
        <p className="text-xs text-[var(--text-secondary)]">
          Or use a{" "}
          <a
            href={CLASSIC_TOKEN_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-[var(--text-primary)]"
          >
            classic token
          </a>{" "}
          (scopes: <code>repo</code>, <code>read:org</code>).
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <input
          type="password"
          value={pat}
          onChange={(e) => { setPat(e.target.value); setError(""); }}
          onKeyDown={(e) => e.key === "Enter" && !vaultMissing && handleSave()}
          placeholder="Paste token here…"
          className="bg-[var(--bg-canvas)] border border-[var(--border-default)] rounded-md px-3 py-1.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-placeholder)] focus:outline-none focus:border-[var(--accent-blue)]"
        />
        {vaultMissing && (
          <>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Set a master password to encrypt your token. It&rsquo;s never sent anywhere — you&rsquo;ll enter it each time you open the extension.
            </p>
            <input
              type="password"
              value={password}
              onChange={(e) => { setPassword(e.target.value); setError(""); }}
              placeholder="Master password (8+ chars)"
              className="bg-[var(--bg-canvas)] border border-[var(--border-default)] rounded-md px-3 py-1.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-placeholder)] focus:outline-none focus:border-[var(--accent-blue)]"
            />
            <input
              type="password"
              value={confirm}
              onChange={(e) => { setConfirm(e.target.value); setError(""); }}
              onKeyDown={(e) => e.key === "Enter" && handleSave()}
              placeholder="Confirm password"
              className="bg-[var(--bg-canvas)] border border-[var(--border-default)] rounded-md px-3 py-1.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-placeholder)] focus:outline-none focus:border-[var(--accent-blue)]"
            />
            {confirm.length > 0 && password !== confirm && (
              <p className="text-xs text-[var(--danger)]">Passwords don&rsquo;t match.</p>
            )}
            {password.length > 0 && password.length < 8 && (
              <p className="text-xs text-[var(--danger)]">Use at least 8 characters.</p>
            )}
          </>
        )}
        <button
          onClick={handleSave}
          disabled={!canSave}
          className="px-3 py-1.5 bg-[var(--btn-primary)] hover:bg-[var(--btn-primary-hover)] text-white text-sm rounded-md disabled:opacity-50 transition-colors"
        >
          {status === "loading" ? "Saving…" : "Save"}
        </button>
        {error && <p className="text-xs text-[var(--danger)]">{error}</p>}
      </div>
    </div>
  );
}

function UnlockedApp({ vaultMissing }: { vaultMissing: boolean }) {
  const { data, isLoading, refetch } = useQuery({
    queryKey: ["prs"],
    queryFn: getCachedData,
  });

  const [syncing, setSyncing] = useState(false);
  const [view, setView] = useState<"prs" | "settings">("prs");
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  // Quick filters — not persisted, reset on popup close
  const [filterNeedsAction, setFilterNeedsAction] = useState(false);
  const [filterMyPRs, setFilterMyPRs] = useState(false);
  const [filterSnoozed, setFilterSnoozed] = useState(false);
  const [watchModalOpen, setWatchModalOpen] = useState(false);
  // Tick once per second to make the "Xs ago" counter live
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(i);
  }, []);

  useEffect(() => {
    getSettings().then(setSettings);
  }, []);

  useEffect(() => {
    browser.storage.local.get("syncing").then((r) => setSyncing(!!r.syncing));
    // Only auto-refresh on popup open if the cache is older than 60s; saves rate-limit budget.
    // Skip entirely if no token is configured — there's nothing to fetch.
    getCachedData().then((cached) => {
      if (cached?.unconfigured) return;
      const fetchedAt = cached?.fetchedAt
        ? new Date(cached.fetchedAt).getTime()
        : 0;
      if (Date.now() - fetchedAt > 60_000) {
        browser.runtime.sendMessage({ type: "REFRESH" });
      }
    });
    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string,
    ) => {
      if (area !== "local") return;
      if (changes.syncing) setSyncing(!!changes.syncing.newValue);
      if (changes.cachedData) refetch();
    };
    browser.storage.onChanged.addListener(listener);
    return () => browser.storage.onChanged.removeListener(listener);
  }, [refetch]);

  async function handleHideRepo(repo: string) {
    const current = await getSettings();
    const already = (current.ignoredRepos ?? []).map((r) => r.toLowerCase());
    if (already.includes(repo.toLowerCase())) return;
    const next = {
      ...current,
      ignoredRepos: [...(current.ignoredRepos ?? []), repo],
    };
    await saveSettings(next);
    setSettings(next);
  }

  async function handleHideAuthor(author: string) {
    const current = await getSettings();
    const already = (current.ignoredAuthors ?? []).map((a) => a.toLowerCase());
    if (already.includes(author.toLowerCase())) return;
    const next = {
      ...current,
      ignoredAuthors: [...(current.ignoredAuthors ?? []), author],
    };
    await saveSettings(next);
    setSettings(next);
  }

  async function handleHidePR(id: number) {
    const pr = (data?.prs ?? []).find((p) => p.id === id);
    if (!pr) return;
    const current = await getSettings();
    const already = current.ignoredPRs ?? [];
    if (already.some((p) => p.id === id)) return;
    const entry = {
      id,
      nodeId: pr.nodeId,
      repo: pr.repo,
      number: pr.number,
      title: pr.title,
      ignoredAt: new Date().toISOString(),
    };
    const next = { ...current, ignoredPRs: [...already, entry] };
    await saveSettings(next);
    setSettings(next);
  }

  async function handleSnoozePR(pr: PRData) {
    const current = await getSettings();
    const already = current.snoozedPRs ?? [];
    if (already.some((p) => p.id === pr.id)) return;
    const entry = {
      id: pr.id,
      nodeId: pr.nodeId,
      repo: pr.repo,
      number: pr.number,
      title: pr.title,
      snoozedAt: new Date().toISOString(),
      snoozedAtUpdatedAt: pr.updatedAt,
    };
    const next = { ...current, snoozedPRs: [...already, entry] };
    await saveSettings(next);
    setSettings(next);
  }

  async function handleUnsnoozePR(id: number) {
    const current = await getSettings();
    const next = {
      ...current,
      snoozedPRs: (current.snoozedPRs ?? []).filter((p) => p.id !== id),
    };
    await saveSettings(next);
    setSettings(next);
    if ((next.snoozedPRs ?? []).length === 0) setFilterSnoozed(false);
  }

  async function handleAddWatch(repo: string, number: number) {
    const current = await getSettings();
    const already = current.watchedPRs ?? [];
    if (already.some((w) => w.repo === repo && w.number === number)) {
      setWatchModalOpen(false);
      return;
    }
    const entry = {
      id: 0,
      nodeId: "",
      repo,
      number,
      title: "",
      addedAt: new Date().toISOString(),
    };
    const next = { ...current, watchedPRs: [...already, entry] };
    await saveSettings(next);
    setSettings(next);
    setWatchModalOpen(false);
    browser.runtime.sendMessage({ type: "REFRESH" });
  }

  async function handleUnwatch(repo: string, number: number) {
    const current = await getSettings();
    const next = {
      ...current,
      watchedPRs: (current.watchedPRs ?? []).filter(
        (w) => !(w.repo === repo && w.number === number),
      ),
    };
    await saveSettings(next);
    setSettings(next);
  }

  async function toggleShowDrafts() {
    const current = await getSettings();
    const next = { ...current, showDrafts: !current.showDrafts };
    await saveSettings(next);
    setSettings(next);
    // Drafts are always fetched; toggle is client-side. No REFRESH needed.
  }

  const ignoredRepoSet = new Set(
    (settings.ignoredRepos ?? []).map((r) => r.toLowerCase()),
  );
  const ignoredPRSet = new Set((settings.ignoredPRs ?? []).map((p) => p.id));
  const ignoredAuthorSet = new Set(
    (settings.ignoredAuthors ?? []).map((a) => a.toLowerCase()),
  );
  const snoozedIdSet = new Set((settings.snoozedPRs ?? []).map((p) => p.id));
  const cutoff =
    Date.now() - settings.freshnessFilterDays * 24 * 60 * 60 * 1000;
  const allPRs = data?.prs ?? [];
  const snoozedCount = (settings.snoozedPRs ?? []).length;

  // Filter at render time so hiding and quick-filter changes take effect immediately
  const prs = allPRs.filter((pr) => {
    const isWatched = pr.matchedSources?.includes("watched");
    if (!isWatched) {
      if (ignoredRepoSet.has(pr.repo.toLowerCase())) return false;
      if (ignoredAuthorSet.has(pr.author.toLowerCase())) return false;
    }
    if (ignoredPRSet.has(pr.id)) return false;
    if (filterSnoozed) {
      return snoozedIdSet.has(pr.id);
    }
    if (snoozedIdSet.has(pr.id)) return false;
    if (!isWatched) {
      if (!settings.showDrafts && pr.isDraft) return false;
      const updated = new Date(pr.updatedAt).getTime();
      if (!isNaN(updated) && updated < cutoff) return false;
    }
    if (filterNeedsAction && !needsAction(pr)) return false;
    if (filterMyPRs && !pr.isMine) return false;
    return true;
  });

  const actionCount = allPRs.filter((pr) => {
    if (ignoredRepoSet.has(pr.repo.toLowerCase())) return false;
    if (ignoredPRSet.has(pr.id)) return false;
    if (ignoredAuthorSet.has(pr.author.toLowerCase())) return false;
    if (snoozedIdSet.has(pr.id)) return false;
    return needsAction(pr);
  }).length;

  const fetchedAtMs = data?.fetchedAt ? new Date(data.fetchedAt).getTime() : 0;
  const elapsed =
    fetchedAtMs > 0
      ? Math.max(0, Math.floor((now - fetchedAtMs) / 1000))
      : null;
  function formatElapsed(s: number): string {
    if (s < 60) return `${s}s ago`;
    const m = Math.floor(s / 60);
    const rem = s % 60;
    if (m < 60) return `${m}m ${rem}s ago`;
    const h = Math.floor(m / 60);
    return `${h}h ${m % 60}m ago`;
  }

  const showDrafts = !!settings.showDrafts;
  const unconfigured = vaultMissing || !!data?.unconfigured;

  const isSidebar =
    typeof document !== "undefined" &&
    document.body.getAttribute("data-mode") === "sidebar";
  return (
    <div
      className={`flex flex-col h-full relative ${isSidebar ? "" : "max-h-[600px]"}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--bg-subtle)] bg-[var(--bg-elevated)] sticky top-0">
        <div className="flex items-center gap-2">
          {view === "settings" ? (
            <button
              onClick={() => setView("prs")}
              className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors p-1 rounded -ml-1"
              title="Back"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 16 16"
                fill="currentColor"
              >
                <path d="M7.78 12.53a.75.75 0 0 1-1.06 0L2.47 8.28a.75.75 0 0 1 0-1.06l4.25-4.25a.751.751 0 0 1 1.042.018.751.751 0 0 1 .018 1.042L4.81 7h7.44a.75.75 0 0 1 0 1.5H4.81l2.97 2.97a.75.75 0 0 1 0 1.06Z" />
              </svg>
            </button>
          ) : null}
          {(view === "settings" || !isSidebar) && (
            <span className="font-semibold text-[var(--text-primary)] text-sm">
              {view === "settings" ? "Settings" : "PR Tracker"}
            </span>
          )}
          {view === "prs" && !unconfigured && actionCount > 0 && (
            <span className="bg-[var(--danger)] text-white text-xs font-bold rounded-full px-1.5 py-0.5 min-w-[18px] text-center leading-none">
              {actionCount}
            </span>
          )}
        </div>
        {view === "prs" && (
          <div className="flex items-center gap-2">
            {!unconfigured && elapsed !== null && (
              <span
                className={`text-xs tabular-nums ${
                  data?.stale ? "text-[var(--warning)]" : "text-[var(--text-secondary)]"
                }`}
              >
                {data?.stale ? `stale · ${formatElapsed(elapsed)}` : formatElapsed(elapsed)}
              </span>
            )}
            {!unconfigured && (
              <button
                onClick={() => browser.runtime.sendMessage({ type: "REFRESH" })}
                className={`transition-colors p-1 rounded ${
                  data?.error
                    ? "text-[var(--danger)] hover:text-[var(--danger)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
                title={data?.error ? `Refresh failed: ${data.error}` : "Refresh"}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 16 16"
                  fill="currentColor"
                  className={
                    syncing ? "animate-spin [animation-direction:reverse]" : ""
                  }
                >
                  <path d="M1.705 8.005a.75.75 0 0 1 .834.656 5.5 5.5 0 0 0 9.592 2.97l-1.204-1.204a.25.25 0 0 1 .177-.427h3.646a.25.25 0 0 1 .25.25l.001 3.646a.25.25 0 0 1-.427.177l-1.38-1.38A7.002 7.002 0 0 1 1.05 8.84a.75.75 0 0 1 .656-.834ZM8 2.5a5.487 5.487 0 0 0-4.131 1.869l1.204 1.204A.25.25 0 0 1 4.896 6H1.25A.25.25 0 0 1 1 5.75V2.104a.25.25 0 0 1 .427-.177l1.38 1.38A7.002 7.002 0 0 1 14.95 7.16a.75.75 0 0 1-1.49.178A5.5 5.5 0 0 0 8 2.5Z" />
                </svg>
              </button>
            )}
            {!unconfigured && <button
              onClick={() => setWatchModalOpen(true)}
              className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors p-1 rounded"
              title="Watch a PR"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 16 16"
                fill="currentColor"
              >
                <path d="M8 2c1.981 0 3.671.992 4.933 2.078 1.27 1.091 2.187 2.345 2.637 3.023a1.62 1.62 0 0 1 0 1.798c-.45.678-1.367 1.932-2.637 3.023C11.671 13.008 9.981 14 8 14c-1.981 0-3.671-.992-4.933-2.078C1.797 10.83.88 9.576.43 8.898a1.62 1.62 0 0 1 0-1.798c.45-.677 1.367-1.931 2.637-3.022C4.329 2.992 6.019 2 8 2ZM1.679 7.932a.12.12 0 0 0 0 .136c.411.622 1.241 1.75 2.366 2.717C5.176 11.758 6.527 12.5 8 12.5c1.473 0 2.824-.742 3.955-1.715 1.124-.967 1.954-2.096 2.366-2.717a.12.12 0 0 0 0-.136c-.412-.621-1.242-1.75-2.366-2.717C10.824 4.242 9.473 3.5 8 3.5c-1.473 0-2.824.742-3.955 1.715-1.124.967-1.954 2.096-2.366 2.717ZM8 10a2 2 0 1 1-.001-3.999A2 2 0 0 1 8 10Z" />
              </svg>
            </button>}
            <button
              onClick={() => setView("settings")}
              className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors p-1 rounded"
              title="Settings"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 16 16"
                fill="currentColor"
              >
                <path d="M8 0a8.2 8.2 0 0 1 .701.031C9.444.095 9.99.645 10.16 1.29l.288 1.107c.018.066.079.158.212.224.231.114.454.243.668.386.123.082.233.09.299.071l1.103-.303c.644-.176 1.392.021 1.82.63.27.385.506.792.704 1.218.315.675.111 1.422-.364 1.891l-.814.806c-.049.048-.098.147-.088.294.016.257.016.515 0 .772-.01.147.038.246.088.294l.814.806c.475.469.679 1.216.364 1.891a7.977 7.977 0 0 1-.704 1.217c-.428.61-1.176.807-1.82.63l-1.102-.302c-.067-.019-.177-.011-.3.071a5.909 5.909 0 0 1-.668.386c-.133.066-.194.158-.211.224l-.29 1.106c-.168.646-.715 1.196-1.458 1.26a8.006 8.006 0 0 1-1.402 0c-.743-.064-1.289-.614-1.458-1.26l-.289-1.106c-.018-.066-.079-.158-.212-.224a5.738 5.738 0 0 1-.668-.386c-.123-.082-.233-.09-.299-.071l-1.103.303c-.644.176-1.392-.021-1.82-.63a8.012 8.012 0 0 1-.704-1.218c-.315-.675-.111-1.422.364-1.891l.814-.806c.049-.048.098-.147.088-.294a6.214 6.214 0 0 1 0-.772c.01-.147-.038-.246-.088-.294l-.814-.806C.075 6.67-.129 5.922.186 5.248a7.98 7.98 0 0 1 .704-1.217c.428-.61 1.176-.807 1.82-.63l1.102.302c.067.019.177.011.3-.071.214-.143.437-.272.668-.386.133-.066.194-.158.211-.224l.29-1.106C5.36.645 5.905.095 6.648.03 7.099.01 7.55 0 8 0Zm-.571 1.525c-.036.003-.108.036-.137.146l-.289 1.105c-.147.561-.549.967-.998 1.189-.173.086-.34.183-.5.29-.417.278-.97.423-1.529.27l-1.103-.303c-.109-.03-.175.016-.195.045-.22.312-.412.644-.573.99-.014.031-.021.11.059.19l.815.806c.411.406.562.957.53 1.456a4.709 4.709 0 0 0 0 .582c.032.499-.119 1.05-.53 1.456l-.815.806c-.081.08-.073.159-.059.19.162.346.353.677.573.989.02.03.085.076.195.046l1.102-.303c.56-.153 1.113-.008 1.53.27.161.107.328.204.501.29.447.222.85.629.997 1.189l.289 1.105c.029.109.101.143.137.146a6.6 6.6 0 0 0 1.142 0c.036-.003.108-.036.137-.146l.289-1.105c.147-.561.549-.967.998-1.189.173-.086.34-.183.5-.29.417-.278.97-.423 1.529-.27l1.103.303c.109.029.175-.016.195-.045.22-.313.411-.644.573-.99.014-.031.021-.11-.059-.19l-.815-.806c-.411-.406-.562-.957-.53-1.456a4.709 4.709 0 0 0 0-.582c-.032-.499.119-1.05.53-1.456l.815-.806c.081-.08.073-.159.059-.19a6.464 6.464 0 0 0-.573-.989c-.02-.03-.085-.076-.195-.046l-1.102.303c-.56.153-1.113.008-1.53-.27a4.44 4.44 0 0 0-.501-.29c-.447-.222-.85-.629-.997-1.189l-.289-1.105c-.029-.11-.101-.143-.137-.146a6.6 6.6 0 0 0-1.142 0ZM11 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM8 9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" />
              </svg>
            </button>
          </div>
        )}
      </div>

      {/* Quick filter bar — only shown in PR list view with a configured token */}
      {view === "prs" && !unconfigured && (
        <div className="flex items-center gap-1.5 px-3 py-1.5 border-b border-[var(--bg-subtle)] bg-[var(--bg-canvas)]">
          <button
            onClick={toggleShowDrafts}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border transition-colors ${
              showDrafts
                ? "bg-[var(--accent-blue)]/10 border-[var(--accent-blue)] text-[var(--accent-blue)]"
                : "bg-transparent border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--text-secondary)]"
            }`}
            title="Include draft PRs"
          >
            {showDrafts ? "Drafts on" : "Drafts"}
          </button>
          {/* <div className="w-px h-3.5 bg-[var(--border-default)] mx-0.5 flex-shrink-0" /> */}
          <button
            onClick={() => {
              setFilterNeedsAction((v) => !v);
              setFilterSnoozed(false);
            }}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border transition-colors ${
              filterNeedsAction
                ? "bg-[var(--warning)]/10 border-[var(--warning)] text-[var(--warning)]"
                : "bg-transparent border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--text-secondary)]"
            }`}
            title="Show only PRs that need your action"
          >
            Needs action
          </button>
          {settings.includeOwnPRs && (
            <button
              onClick={() => {
                setFilterMyPRs((v) => !v);
                setFilterSnoozed(false);
              }}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border transition-colors ${
                filterMyPRs
                  ? "bg-[var(--accent-blue)]/10 border-[var(--accent-blue)] text-[var(--accent-blue)]"
                  : "bg-transparent border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--text-secondary)]"
              }`}
              title="Show only PRs you authored"
            >
              {filterMyPRs ? "My PRs only" : "My PRs"}
            </button>
          )}
          {snoozedCount > 0 && (
            <button
              onClick={() => {
                setFilterSnoozed((v) => !v);
                setFilterNeedsAction(false);
                setFilterMyPRs(false);
              }}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border transition-colors ${
                filterSnoozed
                  ? "bg-[var(--accent-blue)]/10 border-[var(--accent-blue)] text-[var(--accent-blue)]"
                  : "bg-transparent border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--text-secondary)]"
              }`}
              title="Show snoozed PRs"
            >
              Snoozed · {snoozedCount}
            </button>
          )}
        </div>
      )}

      {watchModalOpen && (
        <WatchPRModal
          onAdd={handleAddWatch}
          onClose={() => setWatchModalOpen(false)}
        />
      )}

      {/* Body */}
      <div className="overflow-y-auto flex-1 min-h-0">
        {view === "settings" ? (
          <SettingsView />
        ) : vaultMissing || data?.unconfigured ? (
          <ConnectGitHub vaultMissing={vaultMissing} settings={settings} onConnected={setSettings} />
        ) : (
          <>
            {data?.error && (
              <div className="px-3 py-2 text-[var(--text-secondary)] text-xs bg-[var(--bg-elevated)] border-b border-[var(--bg-subtle)]">
                Couldn't refresh — showing data from {elapsed !== null ? formatElapsed(elapsed) : "before"}
              </div>
            )}
            {data?.warning && (
              <div className="px-3 py-2 text-[var(--text-secondary)] text-xs bg-[var(--bg-elevated)] border-b border-[var(--bg-subtle)]">
                {data.warning}
              </div>
            )}
            {isLoading && prs.length === 0 && (
              <div className="flex items-center justify-center py-12 text-[var(--text-secondary)]">
                Loading…
              </div>
            )}
            {!isLoading && prs.length === 0 && !data?.stale && (
              <div className="flex flex-col items-center justify-center py-12 gap-2 text-[var(--text-secondary)]">
                <svg
                  width="24"
                  height="24"
                  viewBox="0 0 16 16"
                  fill="currentColor"
                >
                  <path d="M8 9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" />
                  <path d="M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM1.5 8a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0Z" />
                </svg>
                <span className="text-sm">No PRs to review</span>
              </div>
            )}
            {prs.map((pr) => (
              <PRRow
                key={pr.id || `${pr.repo}#${pr.number}`}
                pr={pr}
                onHideRepo={handleHideRepo}
                onHidePR={handleHidePR}
                onHideAuthor={handleHideAuthor}
                onSnoozePR={handleSnoozePR}
                onUnsnoozePR={handleUnsnoozePR}
                onUnwatch={handleUnwatch}
                isSnoozedView={filterSnoozed}
              />
            ))}
          </>
        )}
      </div>
    </div>
  );
}
