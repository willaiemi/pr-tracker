import { useState } from "react";
import { createVault } from "../../lib/vault";

export default function SetupScreen() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const tooShort = password.length > 0 && password.length < 8;
  const mismatch = confirm.length > 0 && confirm !== password;
  const canSubmit = password.length >= 8 && confirm === password && !busy;

  function strength(): { label: string; color: string } {
    if (password.length === 0) return { label: "", color: "" };
    if (password.length < 8) return { label: "Too short", color: "var(--danger)" };
    if (password.length < 12) return { label: "Okay", color: "var(--warning)" };
    if (password.length < 16) return { label: "Good", color: "var(--success)" };
    return { label: "Strong", color: "var(--success)" };
  }

  async function handleSubmit() {
    if (!canSubmit) return;
    setBusy(true);
    setError("");
    try {
      await createVault(password);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  const s = strength();

  return (
    <div className="flex flex-col items-center justify-center min-h-[400px] px-6 py-8 gap-4">
      <svg width="36" height="36" viewBox="0 0 16 16" fill="currentColor" className="text-[var(--accent-blue)]">
        <path d="M4 4a4 4 0 0 1 8 0v2h.25c.966 0 1.75.784 1.75 1.75v5.5A1.75 1.75 0 0 1 12.25 15h-8.5A1.75 1.75 0 0 1 2 13.25v-5.5C2 6.784 2.784 6 3.75 6H4V4Zm6.5 2V4a2.5 2.5 0 0 0-5 0v2h5Zm-6.75 1.5a.25.25 0 0 0-.25.25v5.5c0 .138.112.25.25.25h8.5a.25.25 0 0 0 .25-.25v-5.5a.25.25 0 0 0-.25-.25h-8.5Z" />
      </svg>
      <div className="text-center">
        <h2 className="text-base font-semibold text-[var(--text-primary)]">Set a master password</h2>
        <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-xs">
          Your PAT and watch list will be encrypted with this password. It's not stored anywhere — if you forget it, you'll need to reset and re-enter your PAT.
        </p>
      </div>

      <div className="w-full max-w-xs flex flex-col gap-2">
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Master password"
          autoFocus
          className="bg-[var(--bg-canvas)] border border-[var(--border-default)] rounded-md px-3 py-1.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-placeholder)] focus:outline-none focus:border-[var(--accent-blue)]"
        />
        {s.label && (
          <p className="text-xs" style={{ color: s.color }}>
            {s.label}
          </p>
        )}
        <input
          type="password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
          placeholder="Confirm password"
          className="bg-[var(--bg-canvas)] border border-[var(--border-default)] rounded-md px-3 py-1.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-placeholder)] focus:outline-none focus:border-[var(--accent-blue)]"
        />
        {tooShort && (
          <p className="text-xs text-[var(--danger)]">Use at least 8 characters.</p>
        )}
        {mismatch && (
          <p className="text-xs text-[var(--danger)]">Passwords don't match.</p>
        )}
        <button
          onClick={handleSubmit}
          disabled={!canSubmit}
          className="mt-1 px-4 py-1.5 bg-[var(--btn-primary)] hover:bg-[var(--btn-primary-hover)] text-white text-sm rounded-md transition-colors disabled:opacity-50"
        >
          {busy ? "Setting up…" : "Continue"}
        </button>
        {error && <p className="text-xs text-[var(--danger)]">{error}</p>}
      </div>
    </div>
  );
}
