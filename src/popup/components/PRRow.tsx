import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { browser } from "../../lib/browser";
import type { PRData } from "../../lib/types";
import {
  MyReviewBadge,
  NewCommitsBadge,
  ApprovalsBadge,
  CIBadge,
  MergeabilityBadge,
  NeedsAttentionBadge,
  ReadyToMergeBadge,
  MergedBadge,
  ClosedBadge,
  MergeQueueBadge,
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
  onHideAuthor,
  onSnoozePR,
  onUnsnoozePR,
  onUnwatch,
  isSnoozedView,
}: {
  pr: PRData;
  onHideRepo: (repo: string) => void;
  onHidePR: (id: number) => void;
  onHideAuthor: (author: string) => void;
  onSnoozePR: (pr: PRData) => void;
  onUnsnoozePR: (id: number) => void;
  onUnwatch: (repo: string, number: number) => void;
  isSnoozedView: boolean;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [flipUp, setFlipUp] = useState(false);
  const [contextPos, setContextPos] = useState<{ x: number; y: number } | null>(
    null,
  );
  const dotsButtonRef = useRef<HTMLButtonElement>(null);
  const dotsDropdownRef = useRef<HTMLDivElement>(null);
  const contextMenuRef = useRef<HTMLDivElement>(null);

  // Measure the dots dropdown after it mounts and flip it upward if it overflows the viewport
  useLayoutEffect(() => {
    if (!menuOpen) {
      setFlipUp(false);
      return;
    }
    const dropdown = dotsDropdownRef.current;
    const button = dotsButtonRef.current;
    if (!dropdown || !button) return;
    const btnRect = button.getBoundingClientRect();
    const dropH = dropdown.getBoundingClientRect().height;
    if (btnRect.bottom + dropH > window.innerHeight) {
      setFlipUp(true);
    }
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen && !contextPos) return;
    function handleDown(e: MouseEvent) {
      if (
        menuOpen &&
        dotsDropdownRef.current &&
        !dotsDropdownRef.current.contains(e.target as Node) &&
        dotsButtonRef.current &&
        !dotsButtonRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
      if (
        contextPos &&
        contextMenuRef.current &&
        !contextMenuRef.current.contains(e.target as Node)
      ) {
        setContextPos(null);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMenuOpen(false);
        setContextPos(null);
      }
    }
    document.addEventListener("mousedown", handleDown);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleDown);
      document.removeEventListener("keydown", handleKey);
    };
  }, [menuOpen, contextPos]);

  function stopAndRun(e: React.MouseEvent, fn: () => void) {
    e.preventDefault();
    e.stopPropagation();
    fn();
  }

  const sharedMenuProps = {
    pr,
    isSnoozedView,
    onOpenTab: () => browser.tabs.create({ url: pr.url }),
    onOpenWindow: () => browser.windows.create({ url: pr.url, type: "normal" }),
    onCopyLink: () => navigator.clipboard.writeText(pr.url),
    onHidePR: () => onHidePR(pr.id),
    onHideAuthor: () => onHideAuthor(pr.author),
    onHideRepo: () => onHideRepo(pr.repo),
    onSnooze: () => onSnoozePR(pr),
    onUnsnooze: () => onUnsnoozePR(pr.id),
    onUnwatch: () => onUnwatch(pr.repo, pr.number),
  };

  return (
    <div
      className="relative group"
      onMouseLeave={() => setMenuOpen(false)}
      onContextMenu={(e) => {
        e.preventDefault();
        setMenuOpen(false);
        const menuW = 220;
        const menuH = 220;
        const x = Math.min(e.clientX, window.innerWidth - menuW);
        const y = Math.min(e.clientY, window.innerHeight - menuH);
        setContextPos({ x, y });
      }}
    >
      <a
        href={pr.url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => {
          e.preventDefault();
          browser.tabs.create({ url: pr.url });
        }}
        className="flex flex-col gap-1.5 px-3 py-2.5 border-b border-[var(--bg-subtle)] hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer no-underline"
      >
        {/* Top row: repo + number + draft + CI + merge + time */}
        <div className="flex items-center gap-2">
          <span className="text-[var(--text-secondary)] text-xs font-mono">
            {pr.repo}#{pr.number}
          </span>
          {pr.isDraft && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] uppercase tracking-wide bg-[var(--neutral-bg)] text-[var(--text-secondary)] border border-[var(--border-default)]">
              Draft
            </span>
          )}
          <CIBadge status={pr.ciStatus} unavailable={pr.ciUnavailable} />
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
          <span className="text-[var(--text-primary)] text-sm leading-snug line-clamp-2">
            {pr.title}
          </span>
        </div>

        {/* Status row: review/approvals badges + diff */}
        {(() => {
          const state = pr.state ?? "OPEN";
          return (
            <div className="flex items-center gap-1.5 flex-wrap">
              {state === "MERGED" ? (
                <MergedBadge />
              ) : state === "CLOSED" ? (
                <ClosedBadge />
              ) : pr.isInMergeQueue ? (
                <MergeQueueBadge />
              ) : pr.isMine ? (
                <>
                  {(() => {
                    const urgent = (pr.attentionReasons ?? []).filter(
                      (r) => r !== "Ready to merge",
                    );
                    return urgent.length > 0 ? (
                      <NeedsAttentionBadge reasons={urgent} />
                    ) : null;
                  })()}
                  {pr.isReadyToMerge && <ReadyToMergeBadge />}
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs bg-[var(--neutral-bg)] text-[var(--text-secondary)]">
                    Your PR
                  </span>
                </>
              ) : pr.isDraft && pr.myReviewState === null ? null : (
                <MyReviewBadge state={pr.myReviewState} />
              )}
              {state === "OPEN" && !pr.isMine && pr.hasNewCommits && <NewCommitsBadge />}
              <ApprovalsBadge count={pr.approvalCount} approvers={pr.approvers} />
              <span className="ml-auto flex items-center gap-1 text-xs">
                <span className="text-[var(--success)]">+{pr.additions}</span>
                <span className="text-[var(--danger)]">-{pr.deletions}</span>
              </span>
            </div>
          );
        })()}

        {/* Sources row: which filter(s) pulled this PR in */}
        {(pr.matchedSources ?? []).length > 0 && (
          <div className="flex items-center gap-1 flex-wrap">
            {pr.matchedSources.map((src) =>
              src === "watched" ? (
                <span
                  key={src}
                  className="inline-flex items-center gap-0.5 text-[10px] px-1 py-0.5 rounded bg-[var(--accent-blue)]/10 text-[var(--accent-blue)] font-mono leading-none border border-[var(--accent-blue)]/30"
                >
                  <svg
                    width="10"
                    height="10"
                    viewBox="0 0 16 16"
                    fill="currentColor"
                  >
                    <path d="M8 2c1.981 0 3.671.992 4.933 2.078 1.27 1.091 2.187 2.345 2.637 3.023a1.62 1.62 0 0 1 0 1.798c-.45.678-1.367 1.932-2.637 3.023C11.671 13.008 9.981 14 8 14c-1.981 0-3.671-.992-4.933-2.078C1.797 10.83.88 9.576.43 8.898a1.62 1.62 0 0 1 0-1.798c.45-.677 1.367-1.931 2.637-3.022C4.329 2.992 6.019 2 8 2ZM1.679 7.932a.12.12 0 0 0 0 .136c.411.622 1.241 1.75 2.366 2.717C5.176 11.758 6.527 12.5 8 12.5c1.473 0 2.824-.742 3.955-1.715 1.124-.967 1.954-2.096 2.366-2.717a.12.12 0 0 0 0-.136c-.412-.621-1.242-1.75-2.366-2.717C10.824 4.242 9.473 3.5 8 3.5c-1.473 0-2.824.742-3.955 1.715-1.124.967-1.954 2.096-2.366 2.717ZM8 10a2 2 0 1 1-.001-3.999A2 2 0 0 1 8 10Z" />
                  </svg>
                  watched
                </span>
              ) : (
                <span
                  key={src}
                  className="text-[10px] px-1 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--text-secondary)] font-mono leading-none"
                >
                  {src}
                </span>
              ),
            )}
          </div>
        )}
      </a>

      {/* Three-dots menu — appears on hover */}
      <div className="absolute right-2 top-2 hidden group-hover:flex items-center">
        <button
          ref={dotsButtonRef}
          onClick={(e) =>
            stopAndRun(e, () => {
              setContextPos(null);
              setMenuOpen((v) => !v);
            })
          }
          className="p-1 rounded text-[var(--text-placeholder)] hover:text-[var(--text-secondary)] bg-[var(--bg-canvas)] border border-[var(--border-default)] leading-none"
          title="Options"
        >
          <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor">
            <path d="M8 9a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM1.5 9a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm13 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" />
          </svg>
        </button>
        {menuOpen && (
          <div
            ref={dotsDropdownRef}
            className={`absolute right-0 z-10 bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded-md shadow-lg overflow-hidden text-xs ${flipUp ? "bottom-full mb-1" : "top-full mt-1"}`}
          >
            <RowMenuItems
              {...sharedMenuProps}
              onClose={() => setMenuOpen(false)}
            />
          </div>
        )}
      </div>

      {/* Context menu — appears on right-click, positioned at cursor */}
      {contextPos && (
        <div
          ref={contextMenuRef}
          style={{
            position: "fixed",
            left: contextPos.x,
            top: contextPos.y,
            zIndex: 50,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex flex-col bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded-md shadow-lg overflow-hidden text-xs">
            <RowMenuItems
              {...sharedMenuProps}
              onClose={() => setContextPos(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function RowMenuItems({
  pr,
  isSnoozedView,
  onClose,
  onOpenTab,
  onOpenWindow,
  onCopyLink,
  onHidePR,
  onHideAuthor,
  onHideRepo,
  onSnooze,
  onUnsnooze,
  onUnwatch,
}: {
  pr: PRData;
  isSnoozedView: boolean;
  onClose: () => void;
  onOpenTab: () => void;
  onOpenWindow: () => void;
  onCopyLink: () => void;
  onHidePR: () => void;
  onHideAuthor: () => void;
  onHideRepo: () => void;
  onSnooze: () => void;
  onUnsnooze: () => void;
  onUnwatch: () => void;
}) {
  const itemCls =
    "px-3 py-1.5 text-left text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] whitespace-nowrap";
  const isWatched = pr.matchedSources?.includes("watched");

  const closeAfter = (fn: () => void) => () => { fn(); onClose(); };

  return (
    <div className="flex flex-col">
      <button onClick={closeAfter(onOpenTab)} className={itemCls}>
        Open in New Tab
      </button>
      <button onClick={closeAfter(onOpenWindow)} className={itemCls}>
        Open in New Window
      </button>
      <button onClick={closeAfter(onCopyLink)} className={itemCls}>
        Copy Link Address
      </button>
      <div className="border-t border-[var(--border-default)] my-0.5" />
      {isWatched && (
        <>
          <button onClick={closeAfter(onUnwatch)} className={itemCls}>
            Unwatch this PR
          </button>
          <div className="border-t border-[var(--border-default)] my-0.5" />
        </>
      )}
      {isSnoozedView ? (
        <button onClick={closeAfter(onUnsnooze)} className={itemCls}>
          Unsnooze
        </button>
      ) : (
        <button onClick={closeAfter(onSnooze)} className={itemCls}>
          Snooze until next update
        </button>
      )}
      <div className="border-t border-[var(--border-default)] my-0.5" />
      <button onClick={closeAfter(onHidePR)} className={itemCls}>
        Hide this PR
      </button>
      {!pr.isMine && (
        <button onClick={closeAfter(onHideAuthor)} className={itemCls}>
          Hide all from @{pr.author}
        </button>
      )}
      <button onClick={closeAfter(onHideRepo)} className={itemCls}>
        Hide all from {pr.repo.split("/")[1]}
      </button>
    </div>
  );
}
