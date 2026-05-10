import { getSettings, setCachedData } from "../lib/storage";
import { fetchAllPRs, needsAction } from "../lib/queries";

const ALARM_NAME = "pr-tracker-refresh";

chrome.runtime.onInstalled.addListener(() => {
  scheduleAlarm();
  applyDisplayMode();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) {
    refresh();
  }
});

// Only these setting keys actually affect what we fetch from GitHub.
// Anything else (drafts, theme, displayMode, freshness cutoff, scope filters,
// ignoredRepos/PRs, debug toggle, refresh interval) is applied client-side or
// elsewhere and shouldn't trigger a network call.
const FETCH_AFFECTING_KEYS = [
  "pat",
  "includeReviewRequestedMe",
  "includeOwnPRs",
  "teammates",
  "teams",
  "sourceRepos",
  "sourceOrgs",
  "ignoredAuthors",
] as const;

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "sync" || !changes.settings) return;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const oldS: any = changes.settings.oldValue ?? {};
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const newS: any = changes.settings.newValue ?? {};

  if (oldS.refreshIntervalMinutes !== newS.refreshIntervalMinutes) {
    scheduleAlarm();
  }
  if (oldS.displayMode !== newS.displayMode) {
    applyDisplayMode();
  }
  const needsRefetch = FETCH_AFFECTING_KEYS.some(
    (k) => JSON.stringify(oldS[k]) !== JSON.stringify(newS[k])
  );
  if (needsRefetch) refresh();
});

async function applyDisplayMode() {
  const settings = await getSettings();
  if (settings.displayMode === "sidebar") {
    // Clearing the popup makes the action icon click open the side panel
    await chrome.action.setPopup({ popup: "" });
    try {
      await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
    } catch {
      // sidePanel API not available — fall back to popup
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
});

async function scheduleAlarm() {
  const settings = await getSettings();
  await chrome.alarms.clear(ALARM_NAME);
  chrome.alarms.create(ALARM_NAME, {
    periodInMinutes: settings.refreshIntervalMinutes,
    delayInMinutes: settings.refreshIntervalMinutes,
  });
}

async function refresh() {
  await chrome.storage.local.set({ syncing: true });
  const settings = await getSettings();
  const data = await fetchAllPRs(settings);
  await setCachedData(data);
  await chrome.storage.local.set({ syncing: false });

  const actionCount = data.prs.filter(needsAction).length;
  if (actionCount > 0) {
    await chrome.action.setBadgeText({ text: String(actionCount) });
    await chrome.action.setBadgeBackgroundColor({ color: "#e3b341" });
    await chrome.action.setBadgeTextColor({ color: "#000000" });
  } else {
    await chrome.action.setBadgeText({ text: "" });
  }
}

scheduleAlarm();
refresh();
applyDisplayMode();
