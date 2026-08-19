import type { PRData, ReviewState, CIStatus } from "../../lib/types";

const reviewLabels: Record<ReviewState, { label: string; cls: string }> = {
  APPROVED: { label: "Approved", cls: "bg-[var(--success-bg)] text-[var(--success)]" },
  CHANGES_REQUESTED: { label: "Changes requested", cls: "bg-[var(--danger-bg)] text-[var(--danger)]" },
  COMMENTED: { label: "Commented", cls: "bg-[var(--neutral-bg)] text-[var(--text-secondary)]" },
  PENDING: { label: "Review pending", cls: "bg-[var(--neutral-bg)] text-[var(--text-secondary)]" },
  DISMISSED: { label: "Dismissed", cls: "bg-[var(--neutral-bg)] text-[var(--text-secondary)]" },
};

export function MyReviewBadge({ state }: { state: ReviewState | null }) {
  if (!state) {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs bg-[var(--warning-bg)] text-[var(--warning)]">
        <span className="w-1.5 h-1.5 rounded-full bg-[var(--warning)] inline-block" />
        Needs review
      </span>
    );
  }
  const { label, cls } = reviewLabels[state];
  return (
    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs ${cls}`}>
      {label}
    </span>
  );
}

export function NeedsAttentionBadge({ reasons }: { reasons: string[] }) {
  const title = reasons.join(" • ");
  return (
    <span
      title={title}
      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs bg-[var(--danger-bg)] text-[var(--danger)]"
    >
      <span className="w-1.5 h-1.5 rounded-full bg-[var(--danger)] inline-block" />
      Needs attention
    </span>
  );
}

export function ReadyToMergeBadge() {
  return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs bg-[var(--success-bg)] text-[var(--success)]">
      <svg width="10" height="10" viewBox="0 0 16 16" fill="currentColor">
        <path d="M13.78 4.22a.75.75 0 0 1 0 1.06l-7.25 7.25a.75.75 0 0 1-1.06 0L2.22 9.28a.75.75 0 0 1 1.06-1.06L6 10.94l6.72-6.72a.75.75 0 0 1 1.06 0Z" />
      </svg>
      Ready to merge
    </span>
  );
}

export function NewCommitsBadge() {
  return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs bg-[var(--neutral-bg)] text-[var(--warning)]">
      <svg width="10" height="10" viewBox="0 0 16 16" fill="currentColor">
        <path d="M8 2a.75.75 0 0 1 .75.75v4.5h4.5a.75.75 0 0 1 0 1.5h-4.5v4.5a.75.75 0 0 1-1.5 0v-4.5h-4.5a.75.75 0 0 1 0-1.5h4.5v-4.5A.75.75 0 0 1 8 2Z" />
      </svg>
      New commits
    </span>
  );
}

export function ApprovalsBadge({ count, approvers }: { count: number; approvers: string[] }) {
  if (count === 0) return null;
  const title = approvers.join(", ");
  return (
    <span
      title={title}
      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs bg-[var(--success-bg)] text-[var(--success)]"
    >
      <svg width="10" height="10" viewBox="0 0 16 16" fill="currentColor">
        <path d="M13.78 4.22a.75.75 0 0 1 0 1.06l-7.25 7.25a.75.75 0 0 1-1.06 0L2.22 9.28a.75.75 0 0 1 1.06-1.06L6 10.94l6.72-6.72a.75.75 0 0 1 1.06 0Z" />
      </svg>
      {count} approved
    </span>
  );
}

const ciIcons: Record<CIStatus, { icon: string; cls: string; label: string }> = {
  success: { icon: "✓", cls: "text-[var(--success)]", label: "CI passing" },
  failure: { icon: "✗", cls: "text-[var(--danger)]", label: "CI failing" },
  pending: { icon: "●", cls: "text-[var(--warning)]", label: "CI running" },
  unknown: { icon: "○", cls: "text-[var(--text-secondary)]", label: "No CI" },
};

export function CIBadge({ status, unavailable }: { status: CIStatus; unavailable?: boolean }) {
  const { icon, cls, label } = ciIcons[status];
  return (
    <span className={`text-xs font-mono ${cls}`} title={unavailable ? "CI status unavailable" : label}>
      {icon}
    </span>
  );
}

export function MergeabilityBadge({ pr }: { pr: PRData }) {
  if ((pr.state ?? "OPEN") !== "OPEN") return null;
  if (pr.mergeableState === "dirty") {
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs bg-[var(--danger-bg)] text-[var(--danger)]">
        Conflicts
      </span>
    );
  }
  return null;
}

export function MergedBadge() {
  return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs bg-purple-500/10 text-purple-400">
      <svg width="10" height="10" viewBox="0 0 16 16" fill="currentColor">
        <path d="M5.45 5.154A4.25 4.25 0 0 0 9.25 7.5h1.378a2.251 2.251 0 1 1 0 1.5H9.25A5.734 5.734 0 0 1 5 7.123v3.505a2.25 2.25 0 1 1-1.5 0V5.372a2.25 2.25 0 1 1 1.95-.218ZM4.25 13.5a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm8.5-4.5a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5ZM5 3.25a.75.75 0 1 0 0 .005V3.25Z" />
      </svg>
      Merged
    </span>
  );
}

export function ClosedBadge() {
  return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs bg-[var(--neutral-bg)] text-[var(--text-secondary)]">
      <svg width="10" height="10" viewBox="0 0 16 16" fill="currentColor">
        <path d="M3.25 1A2.25 2.25 0 0 1 4 5.372v5.256a2.251 2.251 0 1 1-1.5 0V5.372A2.251 2.251 0 0 1 3.25 1Zm9.5 14a2.25 2.25 0 1 1 0-4.5 2.25 2.25 0 0 1 0 4.5ZM2.5 3.25a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0ZM3.25 12a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm9.5 0a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm-3.69-8.96a.75.75 0 0 1 1.06 0l.97.97.97-.97a.749.749 0 0 1 1.275.326.749.749 0 0 1-.215.734l-.97.97.97.97a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215l-.97-.97-.97.97a.749.749 0 0 1-1.275-.326.749.749 0 0 1 .215-.734l.97-.97-.97-.97a.75.75 0 0 1 0-1.06Z" />
      </svg>
      Closed
    </span>
  );
}

export function MergeQueueBadge() {
  return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs bg-[var(--accent-blue)]/10 text-[var(--accent-blue)]">
      <svg width="10" height="10" viewBox="0 0 16 16" fill="currentColor">
        <path d="M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM1.5 8a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0Zm7-3.25v2.992l2.028.812a.75.75 0 0 1-.557 1.392l-2.5-1A.751.751 0 0 1 7 8.25v-3.5a.75.75 0 0 1 1.5 0Z" />
      </svg>
      In merge queue
    </span>
  );
}
