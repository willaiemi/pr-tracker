export interface Settings {
  pat: string;
  // Sources — expand (OR within)
  includeReviewRequestedMe: boolean;
  includeOwnPRs: boolean;
  teammates: string[]; // GitHub usernames — author:user source (was: source authors)
  teams: string[]; // "org/team-slug" — team-review-requested source
  sourceRepos: string[]; // "owner/repo" — repo:owner/repo source (show all PRs)
  sourceOrgs: string[]; // GitHub org names — org:name source (show all PRs)
  // Scope — narrow (AND with sources, OR within scope; empty = no restriction)
  orgs: string[]; // GitHub org names — org:name scope
  repos: string[]; // "owner/repo" — repo:owner/repo scope
  scopeTeams: string[]; // "org/team-slug" — team-review-requested scope
  scopeAuthors: string[]; // GitHub usernames — author:user scope
  // Always hidden
  ignoredRepos: string[]; // "owner/repo"
  ignoredPRs: number[]; // PR ids
  ignoredAuthors: string[]; // GitHub usernames / bot names
  // Other
  showDrafts: boolean;
  displayMode: "popup" | "sidebar";
  theme: "auto" | "dark" | "light";
  debugDisableEnrichment: boolean;
  refreshIntervalMinutes: number;
  freshnessFilterDays: number;
}

export const DEFAULT_SETTINGS: Settings = {
  pat: "",
  includeReviewRequestedMe: true,
  includeOwnPRs: false,
  teammates: [],
  teams: [],
  sourceRepos: [],
  sourceOrgs: [],
  orgs: [],
  repos: [],
  scopeTeams: [],
  scopeAuthors: [],
  ignoredRepos: [],
  ignoredPRs: [],
  ignoredAuthors: [],
  showDrafts: false,
  displayMode: "popup",
  theme: "auto",
  debugDisableEnrichment: false,
  refreshIntervalMinutes: 5,
  freshnessFilterDays: 14,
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

  matchedSources: string[]; // which query sources pulled this PR in
  isMine: boolean; // PR authored by the authenticated user
  requestedTeams: string[]; // "org/team-slug" entries — teams currently requested as reviewers
}

export interface CachedData {
  prs: PRData[];
  fetchedAt: string;
  error: string | null;
}
