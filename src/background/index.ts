import { getCachedData, getSettings, saveSettings, setCachedData } from "../lib/storage";
import { fetchAllPRs, needsAction } from "../lib/queries";
import { resolveTeamMembers } from "../lib/teamMembers";
import { isUnlocked, isVaultPresent, migrateLegacyVault } from "../lib/vault";
import type { PRData, Settings } from "../lib/types";

const ALARM_NAME = "pr-tracker-refresh";
const LOCK_BADGE = "🔒";

chrome.runtime.onInstalled.addListener(() => {
  migrateLegacyVault();
  scheduleAlarm();
  applyDisplayMode();
  applyLockBadge();
});

chrome.alarms.onAlarm.addListener((alarm) => {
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

chrome.storage.onChanged.addListener((changes, area) => {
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
  if (settings.displayMode === "sidebar") {
    await chrome.action.setPopup({ popup: "" });
    try {
      await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
    } catch {
      await chrome.action.setPopup({ popup: "src/popup/index.html" });
    }
  } else {
    await chrome.action.setPopup({ popup: "src/popup/index.html" });
    try {
      await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
    } catch {
      // ignore — older Chrome
    }
  }
}

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === "REFRESH") refresh();
  if (message?.type === "REFRESH_TEAM_MEMBERS") refreshTeamMembers();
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
    await chrome.alarms.clear(ALARM_NAME);
    return;
  }
  const settings = await getSettings();
  await chrome.alarms.clear(ALARM_NAME);
  if (!settings.pat) return;
  chrome.alarms.create(ALARM_NAME, {
    periodInMinutes: settings.refreshIntervalMinutes,
    delayInMinutes: settings.refreshIntervalMinutes,
  });
}

async function refresh() {
  if (!(await isVaultPresent())) {
    await chrome.action.setBadgeText({ text: "" });
    return;
  }
  if (!(await isUnlocked())) {
    await applyLockBadge();
    return;
  }
  const settings = await getSettings();
  if (!settings.pat) {
    await setCachedData({ prs: [], fetchedAt: new Date().toISOString(), error: null, unconfigured: true });
    await chrome.action.setBadgeText({ text: "" });
    return;
  }
  await chrome.storage.local.set({ syncing: true });
  const data = await fetchAllPRs(settings);
  await setCachedData(data);
  await chrome.storage.local.set({ syncing: false });

  if (!data.error) {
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
    await chrome.action.setBadgeText({ text: "" });
    return;
  }
  const snoozedIds = new Set((settings.snoozedPRs ?? []).map((p) => p.id));
  const actionCount = prs.filter((pr) => !snoozedIds.has(pr.id) && needsAction(pr)).length;
  if (actionCount > 0) {
    await chrome.action.setBadgeText({ text: String(actionCount) });
    await chrome.action.setBadgeBackgroundColor({ color: "#e3b341" });
    await chrome.action.setBadgeTextColor({ color: "#000000" });
  } else {
    await chrome.action.setBadgeText({ text: "" });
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
    await chrome.action.setBadgeText({ text: "" });
    return;
  }
  if (!(await isUnlocked())) {
    await chrome.action.setBadgeText({ text: LOCK_BADGE });
    await chrome.action.setBadgeBackgroundColor({ color: "#444444" });
    return;
  }
  await applyBadgeFromCache();
}

migrateLegacyVault();
scheduleAlarm();
refresh();
applyDisplayMode();
applyLockBadge();
