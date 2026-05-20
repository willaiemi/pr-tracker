import React from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import App from "./App";
import { getSettings } from "../lib/storage";
import { isUnlocked } from "../lib/vault";
import "./index.css";

if (new URLSearchParams(window.location.search).get("mode") === "sidebar") {
  document.body.setAttribute("data-mode", "sidebar");
}

function applyTheme(theme: "auto" | "dark" | "light") {
  const resolved =
    theme === "auto"
      ? window.matchMedia("(prefers-color-scheme: light)").matches
        ? "light"
        : "dark"
      : theme;
  document.body.setAttribute("data-theme", resolved);
}

const mql = window.matchMedia("(prefers-color-scheme: light)");
let currentTheme: "auto" | "dark" | "light" = "auto";

const onSystemChange = () => {
  if (currentTheme === "auto") applyTheme("auto");
};
mql.addEventListener("change", onSystemChange);

// Apply system default immediately; settings are encrypted and may not be readable yet.
applyTheme("auto");

async function loadThemeFromVault() {
  if (!(await isUnlocked())) return;
  try {
    const s = await getSettings();
    currentTheme = s.theme ?? "auto";
    applyTheme(currentTheme);
  } catch {
    // Locked or missing — keep system default
  }
}

loadThemeFromVault();

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.vault) loadThemeFromVault();
  if (area === "session" && changes.vaultKey) loadThemeFromVault();
});

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, gcTime: 5 * 60_000 } },
});

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </React.StrictMode>
);
