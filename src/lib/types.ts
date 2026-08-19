export interface SnoozedPR {
  id: number; // databaseId
  nodeId: string;
  repo: string; // "owner/repo"
  number: number;
  title: string;
  snoozedAt: string; // ISO, when user snoozed
  snoozedAtUpdatedAt: string; // pr.updatedAt at snooze time — un-snooze anchor
}

export interface IgnoredPR {
  id: number; // databaseId
  nodeId: string; // GraphQL node ID — used for batched cleanup lookup
  repo: string; // "owner/repo"
  number: number;
  title: string;
  ignoredAt: string; // ISO timestamp
}

export interface WatchedPR {
  id: number; // databaseId — 0 until first successful fetch resolves it
  nodeId: string; // "" until resolved
  repo: string; // "owner/repo"
  number: number;
  title: string; // "" until resolved
  addedAt: string; // ISO
}

export interface Settings {
  pat: string;
  tokenKind: "classic" | "fine-grained" | "";
  // Sources — expand (OR within)
  includeReviewRequestedMe: boolean;
  includeOwnPRs: boolean;
  teammates: string[]; // GitHub usernames — author:user source (was: source authors)
  teams: string[]; // "org/team-slug" — team-review-requested source
  authorTeams: string[]; // "org/team-slug" — expand to author:member for every team member
  sourceRepos: string[]; // "owner/repo" — repo:owner/repo source (show all PRs)
  sourceOrgs: string[]; // GitHub org names — org:name source (show all PRs)
  // Scope — narrow (AND with sources, OR within scope; empty = no restriction)
  orgs: string[]; // GitHub org names — org:name scope
  repos: string[]; // "owner/repo" — repo:owner/repo scope
  scopeTeams: string[]; // "org/team-slug" — team-review-requested scope
  scopeAuthors: string[]; // GitHub usernames — author:user scope
  // Always hidden
  ignoredRepos: string[]; // "owner/repo"
  ignoredPRs: IgnoredPR[];
  ignoredAuthors: string[]; // GitHub usernames / bot names
  // Snoozed — hidden until next update
  snoozedPRs: SnoozedPR[];
  // Manually watched — cross-repo PRs followed until removed
  watchedPRs: WatchedPR[];
  // Other
  showDrafts: boolean;
  displayMode: "popup" | "sidebar";
  theme: "auto" | "dark" | "light";
  refreshIntervalMinutes: number;
  freshnessFilterDays: number;
  disableToolbarBadge: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  pat: "",
  tokenKind: "",
  includeReviewRequestedMe: true,
  includeOwnPRs: false,
  teammates: [],
  teams: [],
  authorTeams: [],
  sourceRepos: [],
  sourceOrgs: [],
  orgs: [],
  repos: [],
  scopeTeams: [],
  scopeAuthors: [],
  ignoredRepos: [],
  ignoredPRs: [],
  ignoredAuthors: [],
  snoozedPRs: [],
  watchedPRs: [],
  showDrafts: false,
  displayMode: "popup",
  theme: "auto",
  refreshIntervalMinutes: 5,
  freshnessFilterDays: 14,
  disableToolbarBadge: false,
};

export type ReviewState =
  | "PENDING"
  | "APPROVED"
  | "CHANGES_REQUESTED"
  | "COMMENTED"
  | "DISMISSED";

export type CIStatus = "success" | "failure" | "pending" | "unknown";

export interface PRData {
  id: number;
  nodeId: string;
  url: string;
  title: string;
  repo: string; // "owner/repo"
  number: number;
  author: string;
  authorAvatar: string;
  createdAt: string;
  updatedAt: string;
  additions: number;
  deletions: number;
  headSha: string;
  isDraft: boolean;
  mergeable: boolean | null;
  mergeableState: string;

  myReviewState: ReviewState | null;
  myLastReviewCommitId: string | null;
  hasNewCommits: boolean;
  newCommitCount: number;

  approvalCount: number;
  approvers: string[];

  ciStatus: CIStatus;
  ciTotal: number;
  ciFailed: number;
  ciUnavailable?: boolean; // Actions REST lookup failed (network/HTTP) — distinct from a genuine "no CI configured"

  state: "OPEN" | "CLOSED" | "MERGED";
  isInMergeQueue: boolean;

  matchedSources: string[]; // which query sources pulled this PR in
  isMine: boolean; // PR authored by the authenticated user
  requestedTeams: string[]; // "org/team-slug" entries — teams currently requested as reviewers

  // Own-PR signals (only meaningful when isMine === true)
  isReadyToMerge: boolean;
  needsAttention: boolean;
  attentionReasons: string[]; // human-readable triggers, e.g. ["New activity", "Changes requested"]
}

export interface CachedData {
  prs: PRData[];
  fetchedAt: string; // age of the PR data itself — untouched by a failed refresh
  error: string | null; // hard failure message; null on success or partial success
  warning?: string | null; // benign notice (e.g. low rate limit) — never rendered as an error
  stale?: boolean; // last refresh attempt failed (fully or partially); prs/fetchedAt describe older data
  failedSources?: string[]; // labels of source queries that failed on a partial failure
  lastAttemptAt?: string; // ISO timestamp of the last (possibly failed) refresh attempt
  teamErrors?: Record<string, string>; // "org/team-slug" -> error message
  unconfigured?: boolean; // true when no PAT is configured — UI shows friendly empty-state instead of error
}
