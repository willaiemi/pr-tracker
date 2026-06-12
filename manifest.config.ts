import { defineManifest } from "@crxjs/vite-plugin";

const isFirefox = process.env.TARGET === "firefox";

const background = isFirefox
  ? { scripts: ["src/background/index.ts"] as [string], type: "module" as const }
  : { service_worker: "src/background/index.ts", type: "module" as const };

export default defineManifest({
  manifest_version: 3,
  name: "PR Tracker",
  version: "0.1.0",
  description: "Track GitHub PRs that need your attention",
  permissions: isFirefox
    ? (["storage", "alarms"] as ["storage", "alarms"])
    : ["storage", "alarms", "sidePanel"],
  host_permissions: ["https://api.github.com/*"],
  action: {
    default_popup: "src/popup/index.html",
    default_title: "PR Tracker",
  },
  ...(isFirefox
    ? {}
    : { side_panel: { default_path: "src/popup/index.html?mode=sidebar" } }),
  background,
  icons: {
    "16": "icons/icon16.png",
    "48": "icons/icon48.png",
    "128": "icons/icon128.png",
  },
  ...(isFirefox
    ? ({
        browser_specific_settings: {
          gecko: {
            id: "44757344+willaiemi@users.noreply.github.com",
            strict_min_version: "121.0",
          },
        },
      } as object)
    : {}),
});
