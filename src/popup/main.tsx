import React from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import App from "./App";
import "./index.css";

if (new URLSearchParams(window.location.search).get("mode") === "sidebar") {
  document.body.setAttribute("data-mode", "sidebar");
}

// Theme — load from settings synchronously via chrome.storage.sync, with system fallback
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

chrome.storage.sync.get("settings").then((r) => {
  currentTheme = r.settings?.theme ?? "auto";
  applyTheme(currentTheme);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "sync" && changes.settings) {
    const next = changes.settings.newValue?.theme ?? "auto";
    currentTheme = next;
    applyTheme(next);
  }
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
