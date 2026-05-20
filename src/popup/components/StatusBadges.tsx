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

export function CIBadge({ status }: { status: CIStatus }) {
  const { icon, cls, label } = ciIcons[status];
  return (
    <span className={`text-xs font-mono ${cls}`} title={label}>
      {icon}
    </span>
  );
}

export function MergeabilityBadge({ pr }: { pr: PRData }) {
  if (pr.mergeableState === "dirty") {
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs bg-[var(--danger-bg)] text-[var(--danger)]">
        Conflicts
      </span>
    );
  }
  return null;
}
