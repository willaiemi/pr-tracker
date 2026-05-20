import { useState } from "react";
import { unlockVault, resetVault } from "../../lib/vault";

export default function UnlockScreen() {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);

  async function handleUnlock() {
    if (!password || busy) return;
    setBusy(true);
    setError("");
    try {
      await unlockVault(password);
    } catch {
      setError("Incorrect password.");
      setBusy(false);
    }
  }

  async function handleReset() {
    await resetVault();
    setConfirmReset(false);
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-[400px] px-6 py-8 gap-4">
      <svg width="36" height="36" viewBox="0 0 16 16" fill="currentColor" className="text-[var(--accent-blue)]">
        <path d="M4 4a4 4 0 0 1 8 0v2h.25c.966 0 1.75.784 1.75 1.75v5.5A1.75 1.75 0 0 1 12.25 15h-8.5A1.75 1.75 0 0 1 2 13.25v-5.5C2 6.784 2.784 6 3.75 6H4V4Zm6.5 2V4a2.5 2.5 0 0 0-5 0v2h5Zm-6.75 1.5a.25.25 0 0 0-.25.25v5.5c0 .138.112.25.25.25h8.5a.25.25 0 0 0 .25-.25v-5.5a.25.25 0 0 0-.25-.25h-8.5Z" />
      </svg>
      <h2 className="text-base font-semibold text-[var(--text-primary)]">Unlock PR Tracker</h2>

      <div className="w-full max-w-xs flex flex-col gap-2">
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleUnlock()}
          placeholder="Master password"
          autoFocus
          className="bg-[var(--bg-canvas)] border border-[var(--border-default)] rounded-md px-3 py-1.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-placeholder)] focus:outline-none focus:border-[var(--accent-blue)]"
        />
        <button
          onClick={handleUnlock}
          disabled={!password || busy}
          className="px-4 py-1.5 bg-[var(--btn-primary)] hover:bg-[var(--btn-primary-hover)] text-white text-sm rounded-md transition-colors disabled:opacity-50"
        >
          {busy ? "Unlocking…" : "Unlock"}
        </button>
        {error && <p className="text-xs text-[var(--danger)]">{error}</p>}
      </div>

      <button
        onClick={() => setConfirmReset(true)}
        className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline"
      >
        Forgot password? Reset extension
      </button>

      {confirmReset && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
          <div className="bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded-lg p-4 max-w-sm flex flex-col gap-3">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Reset extension?</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              This will erase your saved PAT, settings, and cached PRs. You'll need to set up again. This can't be undone.
            </p>
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setConfirmReset(false)}
                className="px-3 py-1.5 border border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-md text-sm"
              >
                Cancel
              </button>
              <button
                onClick={handleReset}
                className="px-3 py-1.5 bg-[var(--danger)] hover:opacity-90 text-white rounded-md text-sm"
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
