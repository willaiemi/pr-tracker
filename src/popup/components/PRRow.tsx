import { useState } from "react";
import type { PRData } from "../../lib/types";
import {
  MyReviewBadge,
  NewCommitsBadge,
  ApprovalsBadge,
  CIBadge,
  MergeabilityBadge,
} from "./StatusBadges";

function timeAgo(isoDate: string | undefined | null): string {
  if (!isoDate) return "—";
  const diff = Date.now() - new Date(isoDate).getTime();
  if (isNaN(diff) || diff < 0) return "—";
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export default function PRRow({
  pr,
  onHideRepo,
  onHidePR,
}: {
  pr: PRData;
  onHideRepo: (repo: string) => void;
  onHidePR: (id: number) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  function stopAndRun(e: React.MouseEvent, fn: () => void) {
    e.preventDefault();
    e.stopPropagation();
    fn();
  }

  return (
    <div className="relative group">
      <a
        href={pr.url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => {
          e.preventDefault();
          chrome.tabs.create({ url: pr.url });
        }}
        className="flex flex-col gap-1.5 px-3 py-2.5 border-b border-[var(--bg-subtle)] hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer no-underline"
      >
        {/* Top row: repo + number + draft + CI + merge + time */}
        <div className="flex items-center gap-2">
          <span className="text-[var(--text-secondary)] text-xs font-mono">{pr.repo}#{pr.number}</span>
          {pr.isDraft && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] uppercase tracking-wide bg-[var(--neutral-bg)] text-[var(--text-secondary)] border border-[var(--border-default)]">
              Draft
            </span>
          )}
          <CIBadge status={pr.ciStatus} />
          <MergeabilityBadge pr={pr} />
          <span className="ml-auto text-[var(--text-secondary)] text-xs">
            {timeAgo(pr.updatedAt || pr.createdAt)}
          </span>
        </div>

        {/* Title */}
        <div className="flex items-start gap-2">
          <img
            src={pr.authorAvatar}
            alt={pr.author}
            className="w-4 h-4 rounded-full mt-0.5 flex-shrink-0"
          />
          <span className="text-[var(--text-primary)] text-sm leading-snug line-clamp-2">{pr.title}</span>
        </div>

        {/* Status row: review/approvals badges + diff */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {pr.isMine ? (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs bg-[var(--neutral-bg)] text-[var(--text-secondary)]">
              Your PR
            </span>
          ) : (
            <MyReviewBadge state={pr.myReviewState} />
          )}
          {pr.hasNewCommits && <NewCommitsBadge count={pr.newCommitCount} />}
          <ApprovalsBadge count={pr.approvalCount} approvers={pr.approvers} />
          <span className="ml-auto flex items-center gap-1 text-xs">
            <span className="text-[var(--success)]">+{pr.additions}</span>
            <span className="text-[var(--danger)]">-{pr.deletions}</span>
          </span>
        </div>

        {/* Sources row: which filter(s) pulled this PR in */}
        {(pr.matchedSources ?? []).length > 0 && (
          <div className="flex items-center gap-1 flex-wrap">
            {pr.matchedSources.map((src) => (
              <span
                key={src}
                className="text-[10px] px-1 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--text-secondary)] font-mono leading-none"
              >
                {src}
              </span>
            ))}
          </div>
        )}
      </a>

      {/* Hide menu — appears on hover */}
      <div className="absolute right-2 top-2 hidden group-hover:flex items-center">
        <button
          onClick={(e) => stopAndRun(e, () => setMenuOpen((v) => !v))}
          className="p-1 rounded text-[var(--text-placeholder)] hover:text-[var(--text-secondary)] bg-[var(--bg-canvas)] border border-[var(--border-default)] leading-none"
          title="Hide options"
        >
          <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor">
            <path d="M8 9a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM1.5 9a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm13 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" />
          </svg>
        </button>
        {menuOpen && (
          <div className="absolute right-0 top-6 z-10 flex flex-col bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded-md shadow-lg overflow-hidden text-xs">
            <button
              onClick={(e) => stopAndRun(e, () => { onHidePR(pr.id); setMenuOpen(false); })}
              className="px-3 py-1.5 text-left text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] whitespace-nowrap"
            >
              Hide this PR
            </button>
            <button
              onClick={(e) => stopAndRun(e, () => { onHideRepo(pr.repo); setMenuOpen(false); })}
              className="px-3 py-1.5 text-left text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] whitespace-nowrap"
            >
              Hide all from {pr.repo.split("/")[1]}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
