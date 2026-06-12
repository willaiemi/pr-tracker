import React from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import App from "./App";
import { getSettings } from "../lib/storage";
import { browser } from "../lib/browser";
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

// Apply system default immediately; the stored theme loads a tick later.
applyTheme("auto");

async function loadTheme() {
  try {
    const s = await getSettings();
    currentTheme = s.theme ?? "auto";
    applyTheme(currentTheme);
  } catch {
    // Keep system default
  }
}

loadTheme();

browser.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.settings) loadTheme();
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
