import { getCachedData, getSettings, saveSettings, setCachedData } from "../lib/storage";
import { fetchAllPRs, needsAction } from "../lib/queries";
import { resolveTeamMembers } from "../lib/teamMembers";
import { isUnlocked, isVaultPresent, migrateLegacyVault } from "../lib/vault";
import type { PRData, Settings } from "../lib/types";
import { browser } from "../lib/browser";

// chrome.sidePanel is Chrome-only; undefined on Firefox.
const sidePanel = (globalThis as any).chrome?.sidePanel as
  | typeof chrome.sidePanel
  | undefined;

const ALARM_NAME = "pr-tracker-refresh";
const LOCK_BADGE = "🔒";

browser.runtime.onInstalled.addListener(() => {
  migrateLegacyVault();
  scheduleAlarm();
  applyDisplayMode();
  applyLockBadge();
});

browser.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) {
    refresh();
  }
});

const FETCH_AFFECTING_KEYS = [
  "pat",
  "includeReviewRequestedMe",
  "includeOwnPRs",
  "teammates",
  "teams",
  "authorTeams",
  "sourceRepos",
  "sourceOrgs",
  "ignoredAuthors",
] as const;

// Track the last seen settings snapshot so we can decide what changed when the
// encrypted vault blob updates. We can't diff at the storage layer anymore
// because it's a single opaque ciphertext.
let lastSettingsSnapshot: Partial<Settings> | null = null;

async function settingsChanged() {
  if (!(await isVaultPresent()) || !(await isUnlocked())) return;
  const next = await getSettings();
  const prev = lastSettingsSnapshot;
  lastSettingsSnapshot = next;

  if (!prev) {
    // First snapshot after unlock — schedule alarm and refresh
    await scheduleAlarm();
    await applyDisplayMode();
    refresh();
    return;
  }

  if (prev.refreshIntervalMinutes !== next.refreshIntervalMinutes || !!prev.pat !== !!next.pat) {
    await scheduleAlarm();
  }
  if (prev.displayMode !== next.displayMode) {
    await applyDisplayMode();
  }
  if (prev.disableToolbarBadge !== next.disableToolbarBadge) {
    await applyBadgeFromCache();
  }
  const needsRefetch = FETCH_AFFECTING_KEYS.some(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (k) => JSON.stringify((prev as any)[k]) !== JSON.stringify((next as any)[k])
  );
  if (needsRefetch) refresh();
}

browser.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && (changes.encryptedPat || changes.settings)) {
    settingsChanged();
  }
  if (area === "session" && changes.pat) {
    // Unlock or lock just happened
    applyLockBadge();
    if (changes.pat.newValue) {
      // Just unlocked — refresh state
      lastSettingsSnapshot = null;
      settingsChanged();
    }
  }
});

async function applyDisplayMode() {
  if (!(await isUnlocked())) return;
  const settings = await getSettings();
  if (settings.displayMode === "sidebar" && sidePanel) {
    await browser.action.setPopup({ popup: "" });
    try {
      await sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
    } catch {
      await browser.action.setPopup({ popup: "src/popup/index.html" });
    }
  } else {
    await browser.action.setPopup({ popup: "src/popup/index.html" });
    if (sidePanel) {
      try {
        await sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
      } catch {
        // ignore — older Chrome
      }
    }
  }
}

browser.runtime.onMessage.addListener((message: unknown) => {
  const msg = message as Record<string, unknown> | null | undefined;
  if (msg?.type === "REFRESH") refresh();
  if (msg?.type === "REFRESH_TEAM_MEMBERS") refreshTeamMembers();
});

async function refreshTeamMembers() {
  if (!(await isUnlocked())) return;
  const settings = await getSettings();
  if ((settings.authorTeams ?? []).length === 0) return;
  await resolveTeamMembers(settings.pat, settings.authorTeams, { forceRefresh: true });
  await refresh();
}

async function scheduleAlarm() {
  if (!(await isUnlocked())) {
    await browser.alarms.clear(ALARM_NAME);
    return;
  }
  const settings = await getSettings();
  await browser.alarms.clear(ALARM_NAME);
  if (!settings.pat) return;
  browser.alarms.create(ALARM_NAME, {
    periodInMinutes: settings.refreshIntervalMinutes,
    delayInMinutes: settings.refreshIntervalMinutes,
  });
}

async function refresh() {
  if (!(await isVaultPresent())) {
    await browser.action.setBadgeText({ text: "" });
    return;
  }
  if (!(await isUnlocked())) {
    await applyLockBadge();
    return;
  }
  const settings = await getSettings();
  if (!settings.pat) {
    await setCachedData({ prs: [], fetchedAt: new Date().toISOString(), error: null, unconfigured: true });
    await browser.action.setBadgeText({ text: "" });
    return;
  }
  await browser.storage.local.set({ syncing: true });
  const data = await fetchAllPRs(settings);
  await setCachedData(data);
  await browser.storage.local.set({ syncing: false });

  // A partial failure leaves `error` null but `prs` assembled from fewer
  // sources than usual — reconciling snoozes against that list would
  // permanently un-snooze PRs whose source merely errored this cycle.
  if (!data.error && !data.stale) {
    await reconcileSnoozes(settings, data.prs);
  }

  await updateBadge(settings, data.prs);
}

async function reconcileSnoozes(settings: Settings, freshPRs: PRData[]) {
  const snoozed = settings.snoozedPRs ?? [];
  if (snoozed.length === 0) return;

  const freshByNodeId = new Map(freshPRs.map((p) => [p.nodeId, p]));
  const kept = snoozed.filter((entry) => {
    const live = freshByNodeId.get(entry.nodeId);
    if (!live) return false; // PR gone from scope — drop
    return live.updatedAt <= entry.snoozedAtUpdatedAt; // still unchanged — keep
  });

  if (kept.length !== snoozed.length) {
    await saveSettings({ ...settings, snoozedPRs: kept });
  }
}

async function updateBadge(settings: Settings, prs: PRData[]) {
  if (settings.disableToolbarBadge) {
    await browser.action.setBadgeText({ text: "" });
    return;
  }
  const snoozedIds = new Set((settings.snoozedPRs ?? []).map((p) => p.id));
  const actionCount = prs.filter((pr) => !snoozedIds.has(pr.id) && needsAction(pr)).length;
  if (actionCount > 0) {
    await browser.action.setBadgeText({ text: String(actionCount) });
    await browser.action.setBadgeBackgroundColor({ color: "#e3b341" });
    await browser.action.setBadgeTextColor({ color: "#000000" });
  } else {
    await browser.action.setBadgeText({ text: "" });
  }
}

async function applyBadgeFromCache() {
  if (!(await isUnlocked())) {
    await applyLockBadge();
    return;
  }
  const [settings, data] = await Promise.all([getSettings(), getCachedData()]);
  await updateBadge(settings, data?.prs ?? []);
}

async function applyLockBadge() {
  if (!(await isVaultPresent())) {
    await browser.action.setBadgeText({ text: "" });
    return;
  }
  if (!(await isUnlocked())) {
    await browser.action.setBadgeText({ text: LOCK_BADGE });
    await browser.action.setBadgeBackgroundColor({ color: "#444444" });
    return;
  }
  await applyBadgeFromCache();
}

migrateLegacyVault();
scheduleAlarm();
refresh();
applyDisplayMode();
applyLockBadge();
