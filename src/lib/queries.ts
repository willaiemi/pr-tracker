import type { Settings, PRData, CachedData, ReviewState, CIStatus } from "./types";
import { getGraphqlClient } from "./github";
import { getAuthenticatedUser, setAuthenticatedUser, getCachedData, saveSettings, getNoCiContexts, setNoCiContexts } from "./storage";
import { resolveTeamMembers } from "./teamMembers";
import { GraphqlResponseError } from "@octokit/graphql";

// ---------- GraphQL response shapes ----------

interface GqlRateLimit {
  cost: number;
  remaining: number;
  resetAt: string;
  limit: number;
}

interface GqlReview {
  author: { login: string } | null;
  state: ReviewState;
  submittedAt: string | null;
  commit: { oid: string } | null;
}

interface GqlContextNode {
  __typename: string;
  // CheckRun
  name?: string;
  status?: string;
  conclusion?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  // StatusContext
  state?: string;
}

interface GqlReviewRequestNode {
  requestedReviewer:
    | { __typename: "User"; login: string }
    | { __typename: "Team"; combinedSlug: string }
    | { __typename: "Mannequin" }
    | null;
}

interface GqlPullRequest {
  __typename: "PullRequest";
  id: string;
  databaseId: number | null;
  number: number;
  title: string;
  url: string;
  state: "OPEN" | "CLOSED" | "MERGED";
  isInMergeQueue: boolean;
  isDraft: boolean;
  createdAt: string;
  updatedAt: string;
  additions: number;
  deletions: number;
  mergeable: "MERGEABLE" | "CONFLICTING" | "UNKNOWN";
  mergeStateStatus:
    | "CLEAN"
    | "DIRTY"
    | "BEHIND"
    | "BLOCKED"
    | "UNSTABLE"
    | "HAS_HOOKS"
    | "UNKNOWN"
    | "DRAFT";
  repository: { nameWithOwner: string };
  author: { login: string; avatarUrl?: string } | null;
  headRefOid: string | null;
  reviewRequests: { nodes: GqlReviewRequestNode[] | null } | null;
  reviews: { nodes: GqlReview[] | null } | null;
  commits: {
    totalCount: number;
    nodes: Array<{
      commit: {
        oid: string;
        pushedDate: string | null;
        committedDate: string | null;
        statusCheckRollup: {
          state: string;
          contexts: { nodes: GqlContextNode[] | null } | null;
        } | null;
      };
    }> | null;
  } | null;
  recentCommits: {
    nodes: Array<{ commit: { oid: string } }> | null;
  } | null;
  comments: {
    nodes: Array<{ author: { login: string } | null; createdAt: string }> | null;
  } | null;
}

interface GqlSearchResponse {
  rateLimit: GqlRateLimit | null;
  search: {
    issueCount: number;
    pageInfo: { hasNextPage: boolean; endCursor: string | null };
    nodes: Array<GqlPullRequest | { __typename: string }> | null;
  };
}

interface GqlWatchedPRResponse {
  rateLimit: GqlRateLimit | null;
  repository: {
    pullRequest: (GqlPullRequest & { __typename: "PullRequest" }) | null;
  } | null;
}

interface GqlViewerResponse {
  viewer: { login: string };
}

const SEARCH_QUERY = /* GraphQL */ `
  query Search($q: String!, $cursor: String) {
    rateLimit { cost remaining resetAt limit }
    search(type: ISSUE, first: 30, query: $q, after: $cursor) {
      issueCount
      pageInfo { hasNextPage endCursor }
      nodes {
        __typename
        ... on PullRequest {
          id
          databaseId
          number
          title
          url
          state
          isInMergeQueue
          isDraft
          createdAt
          updatedAt
          additions
          deletions
          mergeable
          mergeStateStatus
          repository { nameWithOwner }
          author {
            login
            ... on User { avatarUrl }
          }
          headRefOid
          reviewRequests(first: 50) {
            nodes {
              requestedReviewer {
                __typename
                ... on User { login }
                ... on Team { combinedSlug }
              }
            }
          }
          reviews(first: 100) {
            nodes {
              author { login }
              state
              submittedAt
              commit { oid }
            }
          }
          commits(last: 1) {
            totalCount
            nodes {
              commit {
                oid
                pushedDate
                committedDate
                statusCheckRollup {
                  state
                  contexts(first: 100) {
                    nodes {
                      __typename
                      ... on CheckRun { name status conclusion startedAt completedAt }
                      ... on StatusContext { state }
                    }
                  }
                }
              }
            }
          }
          recentCommits: commits(last: 30) {
            nodes { commit { oid } }
          }
          comments(last: 1) {
            nodes {
              author { login }
              createdAt
            }
          }
        }
      }
    }
  }
`;

const WATCHED_PR_QUERY = /* GraphQL */ `
  query WatchedPR($owner: String!, $name: String!, $number: Int!) {
    rateLimit { cost remaining resetAt limit }
    repository(owner: $owner, name: $name) {
      pullRequest(number: $number) {
        __typename
        id
        databaseId
        number
        title
        url
        state
        isInMergeQueue
        isDraft
        createdAt
        updatedAt
        additions
        deletions
        mergeable
        mergeStateStatus
        repository { nameWithOwner }
        author {
          login
          ... on User { avatarUrl }
        }
        headRefOid
        reviewRequests(first: 50) {
          nodes {
            requestedReviewer {
              __typename
              ... on User { login }
              ... on Team { combinedSlug }
            }
          }
        }
        reviews(first: 100) {
          nodes {
            author { login }
            state
            submittedAt
            commit { oid }
          }
        }
        commits(last: 1) {
          totalCount
          nodes {
            commit {
              oid
              pushedDate
              committedDate
              statusCheckRollup {
                state
                contexts(first: 100) {
                  nodes {
                    __typename
                    ... on CheckRun { name status conclusion startedAt completedAt }
                    ... on StatusContext { state }
                  }
                }
              }
            }
          }
        }
        recentCommits: commits(last: 30) {
          nodes { commit { oid } }
        }
        comments(last: 1) {
          nodes {
            author { login }
            createdAt
          }
        }
      }
    }
  }
`;

const SEARCH_QUERY_NO_CONTEXTS = /* GraphQL */ `
  query Search($q: String!, $cursor: String) {
    rateLimit { cost remaining resetAt limit }
    search(type: ISSUE, first: 30, query: $q, after: $cursor) {
      issueCount
      pageInfo { hasNextPage endCursor }
      nodes {
        __typename
        ... on PullRequest {
          id
          databaseId
          number
          title
          url
          state
          isInMergeQueue
          isDraft
          createdAt
          updatedAt
          additions
          deletions
          mergeable
          mergeStateStatus
          repository { nameWithOwner }
          author {
            login
            ... on User { avatarUrl }
          }
          headRefOid
          reviewRequests(first: 50) {
            nodes {
              requestedReviewer {
                __typename
                ... on User { login }
                ... on Team { combinedSlug }
              }
            }
          }
          reviews(first: 100) {
            nodes {
              author { login }
              state
              submittedAt
              commit { oid }
            }
          }
          commits(last: 1) {
            totalCount
            nodes {
              commit {
                oid
                pushedDate
                committedDate
                statusCheckRollup { state }
              }
            }
          }
          recentCommits: commits(last: 30) {
            nodes { commit { oid } }
          }
          comments(last: 1) {
            nodes {
              author { login }
              createdAt
            }
          }
        }
      }
    }
  }
`;

const WATCHED_PR_QUERY_NO_CONTEXTS = /* GraphQL */ `
  query WatchedPR($owner: String!, $name: String!, $number: Int!) {
    rateLimit { cost remaining resetAt limit }
    repository(owner: $owner, name: $name) {
      pullRequest(number: $number) {
        __typename
        id
        databaseId
        number
        title
        url
        state
        isInMergeQueue
        isDraft
        createdAt
        updatedAt
        additions
        deletions
        mergeable
        mergeStateStatus
        repository { nameWithOwner }
        author {
          login
          ... on User { avatarUrl }
        }
        headRefOid
        reviewRequests(first: 50) {
          nodes {
            requestedReviewer {
              __typename
              ... on User { login }
              ... on Team { combinedSlug }
            }
          }
        }
        reviews(first: 100) {
          nodes {
            author { login }
            state
            submittedAt
            commit { oid }
          }
        }
        commits(last: 1) {
          totalCount
          nodes {
            commit {
              oid
              pushedDate
              committedDate
              statusCheckRollup { state }
            }
          }
        }
        recentCommits: commits(last: 30) {
          nodes { commit { oid } }
        }
        comments(last: 1) {
          nodes {
            author { login }
            createdAt
          }
        }
      }
    }
  }
`;

// ---------- Mappers ----------

function mapMergeable(v: GqlPullRequest["mergeable"]): boolean | null {
  if (v === "MERGEABLE") return true;
  if (v === "CONFLICTING") return false;
  return null;
}

function mapMergeStateStatus(v: GqlPullRequest["mergeStateStatus"]): string {
  // REST returned lowercase strings (e.g. "dirty", "clean"). UI checks === "dirty".
  return v.toLowerCase();
}

function checkRunTimestamp(c: GqlContextNode): number {
  const t = c.completedAt ?? c.startedAt;
  return t ? new Date(t).getTime() : 0;
}

function mapRollupState(state: string): CIStatus {
  if (state === "SUCCESS") return "success";
  if (state === "FAILURE" || state === "ERROR") return "failure";
  if (state === "PENDING" || state === "EXPECTED") return "pending";
  return "unknown";
}

function isForbiddenContextsOnly(errors: ReadonlyArray<{ type?: string; path?: ReadonlyArray<string | number> }> | undefined): boolean {
  if (!errors || errors.length === 0) return false;
  return errors.every(
    (e) =>
      e.type === "FORBIDDEN" &&
      Array.isArray(e.path) &&
      e.path.some((p) => p === "statusCheckRollup")
  );
}

function deriveCi(
  rollupContexts: GqlContextNode[],
  rollupState?: string | null
): { ciStatus: CIStatus; ciTotal: number; ciFailed: number } {
  // Dedupe CheckRuns: GitHub returns every run (including superseded ones from
  // re-runs) in statusCheckRollup.contexts. Group by name and keep the latest
  // by completedAt (falling back to startedAt for in-progress runs).
  const latestCheckByName = new Map<string, GqlContextNode>();
  const statusContexts: GqlContextNode[] = [];
  for (const c of rollupContexts) {
    if (c.__typename === "CheckRun") {
      const key = c.name ?? "";
      const existing = latestCheckByName.get(key);
      if (!existing || checkRunTimestamp(c) > checkRunTimestamp(existing)) {
        latestCheckByName.set(key, c);
      }
    } else if (c.__typename === "StatusContext") {
      statusContexts.push(c);
    }
  }

  const deduped = [...latestCheckByName.values(), ...statusContexts];
  const ciTotal = deduped.length;
  let ciFailed = 0;
  let ciPending = 0;
  for (const c of deduped) {
    if (c.__typename === "CheckRun") {
      if (c.conclusion === "FAILURE" || c.conclusion === "TIMED_OUT") ciFailed++;
      else if (c.status === "IN_PROGRESS" || c.status === "QUEUED" || c.status === "PENDING") ciPending++;
    } else if (c.__typename === "StatusContext") {
      if (c.state === "FAILURE" || c.state === "ERROR") ciFailed++;
      else if (c.state === "PENDING" || c.state === "EXPECTED") ciPending++;
    }
  }
  let ciStatus: CIStatus;
  if (ciTotal === 0) ciStatus = rollupState ? mapRollupState(rollupState) : "unknown";
  else if (ciFailed > 0) ciStatus = "failure";
  else if (ciPending > 0) ciStatus = "pending";
  else ciStatus = "success";
  return { ciStatus, ciTotal, ciFailed };
}

interface ActionsCIResult {
  ciStatus: CIStatus;
  ciTotal: number;
  ciFailed: number;
  unavailable: boolean; // true when the lookup itself failed (network/HTTP) — distinct from a genuine zero-runs answer
}

async function fetchActionsCI(
  pat: string,
  owner: string,
  repo: string,
  sha: string
): Promise<ActionsCIResult> {
  const noRuns = { ciStatus: "unknown" as CIStatus, ciTotal: 0, ciFailed: 0, unavailable: false };
  const failed = { ciStatus: "unknown" as CIStatus, ciTotal: 0, ciFailed: 0, unavailable: true };
  let resp: Response;
  try {
    resp = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/actions/runs?head_sha=${sha}&per_page=20`,
      {
        headers: {
          Authorization: `Bearer ${pat}`,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
        },
      }
    );
  } catch {
    return failed;
  }
  if (!resp.ok) return failed;

  let data: { workflow_runs?: Array<{ status: string; conclusion: string | null }> };
  try {
    data = await resp.json();
  } catch {
    return failed;
  }

  const runs = data.workflow_runs ?? [];
  if (runs.length === 0) return noRuns;

  const failedConclusions = new Set(["failure", "timed_out", "action_required"]);
  const pendingStatuses = new Set(["in_progress", "queued", "waiting", "requested", "pending"]);

  const failedRuns = runs.filter(
    (r) => r.status === "completed" && failedConclusions.has(r.conclusion ?? "")
  );
  const stillRunning = runs.filter((r) => pendingStatuses.has(r.status));

  // A failure is definitive even if other runs are still in progress
  if (failedRuns.length > 0)
    return { ciStatus: "failure", ciTotal: runs.length, ciFailed: failedRuns.length, unavailable: false };
  if (stillRunning.length > 0)
    return { ciStatus: "pending", ciTotal: runs.length, ciFailed: 0, unavailable: false };
  return { ciStatus: "success", ciTotal: runs.length, ciFailed: 0, unavailable: false };
}

function reapplyAttentionAfterCIUpdate(pr: PRData): void {
  if (!pr.isMine || pr.isDraft) return;
  // Rebuild CI-dependent attention reasons; non-CI reasons (New activity, Changes requested) stay
  const reasons = pr.attentionReasons.filter(
    (r) => r !== "CI failing" && r !== "Ready to merge"
  );
  if (pr.ciStatus === "failure") reasons.push("CI failing");
  const readyToMerge =
    pr.mergeableState === "clean" && pr.approvalCount >= 1 && pr.ciStatus !== "failure";
  if (readyToMerge) reasons.push("Ready to merge");
  pr.attentionReasons = reasons;
  pr.isReadyToMerge = readyToMerge;
  pr.needsAttention = reasons.length > 0;
}

async function supplementActionsCI(pat: string, prs: PRData[]): Promise<void> {
  const qualifying = prs.filter(
    (pr) =>
      pr.state === "OPEN" &&
      !pr.isDraft &&
      pr.headSha !== "" &&
      (pr.ciStatus === "pending" || pr.ciStatus === "unknown")
  );
  if (qualifying.length === 0) return;
  await Promise.all(
    qualifying.map(async (pr) => {
      const [owner, repo] = pr.repo.split("/");
      const result = await fetchActionsCI(pat, owner, repo, pr.headSha);
      pr.ciUnavailable = result.unavailable;
      if (result.ciStatus !== "unknown") {
        pr.ciStatus = result.ciStatus;
        pr.ciTotal = result.ciTotal;
        pr.ciFailed = result.ciFailed;
        reapplyAttentionAfterCIUpdate(pr);
      }
    })
  );
}

function deriveNewCommitCount(
  recentCommits: Array<{ commit: { oid: string } }>,
  lastReviewOid: string | null,
  headOid: string
): number {
  if (!lastReviewOid) return 0;
  // recentCommits is oldest → newest from `commits(last: 30)`
  const idx = recentCommits.findIndex((c) => c.commit.oid === lastReviewOid);
  if (idx === -1) {
    // Reviewed commit was force-pushed away or older than the last 30 commits.
    // Best-effort: indicate "at least one new commit" if head differs.
    return headOid && headOid !== lastReviewOid ? 1 : 0;
  }
  return recentCommits.length - 1 - idx;
}

function buildPRData(
  node: GqlPullRequest,
  myLogin: string,
  matchedSources: string[]
): PRData {
  const repo = node.repository.nameWithOwner;
  const headSha = node.headRefOid ?? "";

  // My last submitted review (excluding PENDING)
  const reviewNodes = node.reviews?.nodes ?? [];
  const myReviews = reviewNodes
    .filter((r): r is GqlReview => r !== null && r.author?.login === myLogin && r.state !== "PENDING")
    .sort((a, b) => {
      const aT = a.submittedAt ? new Date(a.submittedAt).getTime() : 0;
      const bT = b.submittedAt ? new Date(b.submittedAt).getTime() : 0;
      return bT - aT;
    });
  const lastReview = myReviews[0] ?? null;
  const myLastReviewCommitId = lastReview?.commit?.oid ?? null;
  const hasNewCommits = lastReview !== null && myLastReviewCommitId !== headSha;

  // Approvals from others — latest review per user
  const latestByUser = new Map<string, GqlReview>();
  for (const r of reviewNodes) {
    if (!r) continue;
    const login = r.author?.login;
    if (!login || login === myLogin) continue;
    latestByUser.set(login, r);
  }
  const approvers = Array.from(latestByUser.entries())
    .filter(([, r]) => r.state === "APPROVED")
    .map(([login]) => login);

  // CI status from statusCheckRollup
  const rollup = node.commits?.nodes?.[0]?.commit?.statusCheckRollup ?? null;
  const rollupContexts = rollup?.contexts?.nodes?.filter((c): c is GqlContextNode => c !== null) ?? [];
  const { ciStatus, ciTotal, ciFailed } = deriveCi(rollupContexts, rollup?.state);

  // New commit count — approximate via commits(last: 30) window.
  // If the user has reviewed and >30 commits have landed since, this undercounts.
  const recent = node.recentCommits?.nodes?.filter((c): c is { commit: { oid: string } } => c !== null) ?? [];
  const newCommitCount = hasNewCommits
    ? deriveNewCommitCount(recent, myLastReviewCommitId, headSha)
    : 0;

  // Requested teams (combinedSlug already "org/slug")
  const requestedTeams: string[] = [];
  for (const rr of node.reviewRequests?.nodes ?? []) {
    const r = rr?.requestedReviewer;
    if (r && r.__typename === "Team") requestedTeams.push(r.combinedSlug);
  }

  const author = node.author?.login ?? "";
  const id = node.databaseId ?? 0;
  const isMine = author === myLogin;

  const headCommit = node.commits?.nodes?.[0]?.commit ?? null;
  const pushCutoff = headCommit?.pushedDate ?? headCommit?.committedDate ?? null;
  const pushCutoffMs = pushCutoff ? new Date(pushCutoff).getTime() : null;
  const mergeStateLower = mapMergeStateStatus(node.mergeStateStatus);

  const attentionReasons: string[] = [];
  let isReadyToMerge = false;
  if (isMine && !node.isDraft) {
    const hasNewReview = reviewNodes.some(
      (r) =>
        r &&
        r.author?.login !== myLogin &&
        r.state !== "CHANGES_REQUESTED" &&
        r.submittedAt &&
        pushCutoffMs != null &&
        new Date(r.submittedAt).getTime() > pushCutoffMs,
    );
    const lastComment = node.comments?.nodes?.[0] ?? null;
    const hasNewComment =
      lastComment != null &&
      lastComment.author?.login !== myLogin &&
      pushCutoffMs != null &&
      new Date(lastComment.createdAt).getTime() > pushCutoffMs;
    if (hasNewReview || hasNewComment) {
      attentionReasons.push("New activity");
    }
    const changesRequested = reviewNodes.some(
      (r) =>
        r &&
        r.author?.login !== myLogin &&
        r.state === "CHANGES_REQUESTED" &&
        r.submittedAt &&
        pushCutoffMs != null &&
        new Date(r.submittedAt).getTime() > pushCutoffMs
    );
    if (changesRequested) attentionReasons.push("Changes requested");
    if (ciStatus === "failure") attentionReasons.push("CI failing");
    if (
      mergeStateLower === "clean" &&
      approvers.length >= 1 &&
      ciStatus !== "failure"
    ) {
      isReadyToMerge = true;
      attentionReasons.push("Ready to merge");
    }
  }
  const needsAttention = attentionReasons.length > 0;

  return {
    id,
    nodeId: node.id,
    url: node.url,
    title: node.title,
    repo,
    number: node.number,
    author,
    authorAvatar: node.author?.avatarUrl ?? "",
    createdAt: node.createdAt,
    updatedAt: node.updatedAt,
    additions: node.additions,
    deletions: node.deletions,
    headSha,
    isDraft: node.isDraft,
    mergeable: mapMergeable(node.mergeable),
    mergeableState: mergeStateLower,
    myReviewState: lastReview ? lastReview.state : null,
    myLastReviewCommitId,
    hasNewCommits,
    newCommitCount,
    approvalCount: approvers.length,
    approvers,
    ciStatus,
    ciTotal,
    ciFailed,
    state: node.state ?? "OPEN",
    isInMergeQueue: node.isInMergeQueue ?? false,
    matchedSources,
    isMine,
    requestedTeams,
    isReadyToMerge,
    needsAttention,
    attentionReasons,
  };
}

// ---------- GraphQL fetch helpers ----------

type GqlClient = ReturnType<typeof getGraphqlClient>;

async function getMyLogin(client: GqlClient): Promise<string> {
  const cached = await getAuthenticatedUser();
  if (cached) return cached;
  const data = await client<GqlViewerResponse>(`query { viewer { login } }`);
  await setAuthenticatedUser(data.viewer.login);
  return data.viewer.login;
}

interface QueryRunResult {
  prs: PRData[];
  rateLimitRemaining: number | null;
  truncated: boolean;
}

async function runSearchQuery(
  client: GqlClient,
  q: string,
  label: string,
  myLogin: string,
  withContexts: boolean
): Promise<QueryRunResult> {
  const prs: PRData[] = [];
  let cursor: string | null = null;
  let rateLimitRemaining: number | null = null;
  let truncated = false;
  const query = withContexts ? SEARCH_QUERY : SEARCH_QUERY_NO_CONTEXTS;

  while (true) {
    let data: GqlSearchResponse;
    try {
      data = await client<GqlSearchResponse>(query, { q, cursor });
    } catch (err) {
      if (err instanceof GraphqlResponseError && isForbiddenContextsOnly(err.errors)) {
        await setNoCiContexts(true);
        data = err.data as GqlSearchResponse;
      } else {
        throw err;
      }
    }
    rateLimitRemaining = data.rateLimit?.remaining ?? rateLimitRemaining;

    const nodes = data.search.nodes ?? [];
    for (const n of nodes) {
      if (!n || n.__typename !== "PullRequest") continue;
      const pr = n as GqlPullRequest;
      if (pr.databaseId == null) continue;
      prs.push(buildPRData(pr, myLogin, [label]));
    }

    if (!data.search.pageInfo.hasNextPage) break;
    cursor = data.search.pageInfo.endCursor;
    if (!cursor) break;
  }

  return { prs, rateLimitRemaining, truncated };
}

// ---------- Partial-failure handling ----------

const RESURRECT_MAX_CACHE_AGE_MS = 60 * 60 * 1000; // 1 hour

/**
 * Re-inserts cached PRs whose source failed this cycle, so one bad query
 * doesn't make its PRs disappear from the list. Mutates `byId` in place.
 *
 * Skips PRs already present (a source that succeeded already produced the
 * fresh copy — that one wins) and skips entirely once the cache is old
 * enough that "still there" would be a guess rather than a fact.
 */
export function mergeStaleSources(
  byId: Map<number, PRData>,
  cachedPRs: PRData[],
  failedLabels: string[],
  cacheAgeMs: number
): void {
  if (failedLabels.length === 0 || cacheAgeMs > RESURRECT_MAX_CACHE_AGE_MS) return;
  const failedSet = new Set(failedLabels);
  for (const pr of cachedPRs) {
    if (byId.has(pr.id)) continue;
    if (pr.matchedSources.some((s) => failedSet.has(s))) {
      byId.set(pr.id, pr);
    }
  }
}

// ---------- Public API ----------

const REQUIRED_CLASSIC_SCOPES = ["repo", "read:org"] as const;

export type ScopeValidationResult =
  | { ok: true; tokenKind: "classic" | "fine-grained" }
  | { ok: false; reason: string };

export async function validateTokenScopes(pat: string): Promise<ScopeValidationResult> {
  let res: Response;
  try {
    res = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${pat}`,
        Accept: "application/vnd.github+json",
      },
    });
  } catch (err) {
    return { ok: false, reason: `Could not reach GitHub to verify token: ${err instanceof Error ? err.message : String(err)}` };
  }

  if (!res.ok) {
    return { ok: false, reason: `GitHub rejected the token (HTTP ${res.status}).` };
  }

  // Classic PATs always emit x-oauth-scopes (even when empty string).
  // Fine-grained PATs do not emit it at all.
  const oauthScopesHeader = res.headers.get("x-oauth-scopes");

  if (oauthScopesHeader === null) {
    // Fine-grained PAT — accept without scope check; clear capability flag so it re-evaluates
    await setNoCiContexts(false);
    return { ok: true, tokenKind: "fine-grained" };
  }

  // Classic PAT — enforce exact required scopes
  const scopes = oauthScopesHeader.split(",").map((s) => s.trim()).filter(Boolean);
  const scopeSet = new Set(scopes);
  const required = new Set<string>(REQUIRED_CLASSIC_SCOPES);

  const missing = [...required].filter((s) => !scopeSet.has(s));
  if (missing.length > 0) {
    return { ok: false, reason: `Token is missing required scope(s): ${missing.join(", ")}.` };
  }

  const extra = scopes.filter((s) => !required.has(s));
  if (extra.length > 0) {
    return {
      ok: false,
      reason: `Token has more permissions than needed. Please create a new token with only \`repo\` and \`read:org\`. Extra scopes: ${extra.join(", ")}.`,
    };
  }

  await setNoCiContexts(false);
  return { ok: true, tokenKind: "classic" };
}

export async function fetchAllPRs(settings: Settings): Promise<CachedData> {
  if (!settings.pat) {
    return { prs: [], fetchedAt: new Date().toISOString(), error: null, unconfigured: true };
  }

  const client = getGraphqlClient(settings.pat);
  // Hoisted so both the partial-failure merge below and the catch-all fallback
  // can use the same cache read instead of racing two separate reads.
  const previousData = await getCachedData();

  try {
    const [myLogin, teamResolution] = await Promise.all([
      getMyLogin(client),
      resolveTeamMembers(settings.pat, settings.authorTeams ?? []),
    ]);

    // Build source qualifiers (OR within)
    const sourceQuals: Array<{ q: string; label: string }> = [];
    if (settings.includeReviewRequestedMe !== false) {
      sourceQuals.push({ q: "review-requested:@me", label: "req:@me" });
      sourceQuals.push({ q: "reviewed-by:@me", label: "reviewed:@me" });
    }
    if (settings.includeOwnPRs) {
      sourceQuals.push({ q: `author:${myLogin}`, label: "my PRs" });
    }
    for (const a of settings.teammates) {
      sourceQuals.push({ q: `author:${a}`, label: `by:${a}` });
    }
    for (const t of settings.teams) {
      sourceQuals.push({ q: `team-review-requested:${t}`, label: `team:${t.split("/")[1] ?? t}` });
    }
    const existingTeammates = new Set(settings.teammates.map((a) => a.toLowerCase()));
    const addedTeamLogins = new Set<string>();
    for (const team of (settings.authorTeams ?? [])) {
      const logins = teamResolution.members[team] ?? [];
      const teamLabel = team.split("/")[1] ?? team;
      for (const login of logins) {
        const key = login.toLowerCase();
        if (!existingTeammates.has(key) && !addedTeamLogins.has(key)) {
          addedTeamLogins.add(key);
          sourceQuals.push({ q: `author:${login}`, label: `team:${teamLabel}` });
        }
      }
    }
    for (const r of (settings.sourceRepos ?? [])) {
      sourceQuals.push({ q: `repo:${r}`, label: `repo:${r.split("/")[1] ?? r}` });
    }
    for (const o of (settings.sourceOrgs ?? [])) {
      sourceQuals.push({ q: `org:${o}`, label: `org:${o}` });
    }

    const scopeQuals: Array<{ q: string; label: string }> = [];
    for (const o of settings.orgs) {
      scopeQuals.push({ q: `org:${o}`, label: `org:${o}` });
    }
    for (const r of settings.repos) {
      scopeQuals.push({ q: `repo:${r}`, label: `repo:${r.split("/")[1] ?? r}` });
    }
    for (const t of (settings.scopeTeams ?? [])) {
      scopeQuals.push({ q: `team-review-requested:${t}`, label: `scope-team:${t.split("/")[1] ?? t}` });
    }
    for (const a of (settings.scopeAuthors ?? [])) {
      scopeQuals.push({ q: `author:${a}`, label: `scope-by:${a}` });
    }

    const base = `is:pr is:open`;

    const queryDefs: Array<{ query: string; label: string }> = [];
    if (sourceQuals.length === 0 && scopeQuals.length === 0) {
      // nothing configured
    } else if (sourceQuals.length === 0) {
      for (const sc of scopeQuals) {
        queryDefs.push({ query: `${base} ${sc.q}`, label: sc.label });
      }
    } else {
      for (const src of sourceQuals) {
        queryDefs.push({ query: `${base} ${src.q}`, label: src.label });
      }
    }

    // Fire all search queries + watched PR queries in parallel
    const watchedEntries = settings.watchedPRs ?? [];
    const withContexts = !(await getNoCiContexts());
    const watchedQuery = withContexts ? WATCHED_PR_QUERY : WATCHED_PR_QUERY_NO_CONTEXTS;
    const [searchSettled, watchedFetches] = await Promise.all([
      Promise.allSettled(
        queryDefs.map(({ query, label }) => runSearchQuery(client, query, label, myLogin, withContexts))
      ),
      Promise.allSettled(
        watchedEntries.map(async (w) => {
          const [owner, name] = w.repo.split("/");
          let res: GqlWatchedPRResponse;
          try {
            res = await client<GqlWatchedPRResponse>(watchedQuery, { owner, name, number: w.number });
          } catch (err) {
            if (err instanceof GraphqlResponseError && isForbiddenContextsOnly(err.errors)) {
              await setNoCiContexts(true);
              res = err.data as GqlWatchedPRResponse;
            } else {
              throw err;
            }
          }
          const node = res.repository?.pullRequest;
          if (!node || node.__typename !== "PullRequest") return null;
          return buildPRData(node, myLogin, ["watched"]);
        })
      ),
    ]);

    // Split search results into what succeeded vs. which source labels failed.
    const results: QueryRunResult[] = [];
    const failedLabels: string[] = [];
    searchSettled.forEach((r, i) => {
      if (r.status === "fulfilled") results.push(r.value);
      else failedLabels.push(queryDefs[i].label);
    });

    // Every configured source failed — there's no partial data worth assembling.
    // Fall through to the catch below so we return the last-good cache marked
    // stale instead of a list built from nothing.
    if (queryDefs.length > 0 && results.length === 0) {
      throw new Error(
        `GitHub search failed for all sources (${failedLabels.length}/${queryDefs.length})`
      );
    }

    // Dedupe by databaseId, tracking all matched sources per PR
    const byId = new Map<number, PRData>();
    for (const result of results) {
      for (const pr of result.prs) {
        const existing = byId.get(pr.id);
        if (!existing) {
          byId.set(pr.id, pr);
        } else if (!existing.matchedSources.includes(pr.matchedSources[0])) {
          existing.matchedSources.push(pr.matchedSources[0]);
        }
      }
    }

    // Merge watched PRs into byId; tag with "watched" even if already present from search
    const resolvedWatched: Array<{ repo: string; number: number; id: number; nodeId: string; title: string }> = [];
    for (let i = 0; i < watchedFetches.length; i++) {
      const r = watchedFetches[i];
      if (r.status !== "fulfilled") {
        if (!failedLabels.includes("watched")) failedLabels.push("watched");
        continue;
      }
      const pr = r.value;
      if (!pr) continue;
      const existing = byId.get(pr.id);
      if (!existing) {
        byId.set(pr.id, pr);
      } else if (!existing.matchedSources.includes("watched")) {
        existing.matchedSources.push("watched");
      }
      // Track resolved metadata for write-back
      const w = watchedEntries[i];
      if (w && (w.id === 0 || w.title === "")) {
        resolvedWatched.push({ repo: w.repo, number: w.number, id: pr.id, nodeId: pr.nodeId, title: pr.title });
      }
    }

    // Resurrect cached PRs from sources that failed this cycle so a single bad
    // query doesn't make its PRs vanish from the list. Skipped once the cache
    // itself is too old to trust as a stand-in for "still there".
    const cacheAgeMs = previousData?.fetchedAt
      ? Date.now() - new Date(previousData.fetchedAt).getTime()
      : Infinity;
    mergeStaleSources(byId, previousData?.prs ?? [], failedLabels, cacheAgeMs);

    // Write back resolved id/nodeId/title for newly-added watched entries
    if (resolvedWatched.length > 0) {
      const updatedWatched = (settings.watchedPRs ?? []).map((w) => {
        const resolved = resolvedWatched.find((r) => r.repo === w.repo && r.number === w.number);
        if (!resolved) return w;
        return { ...w, id: resolved.id, nodeId: resolved.nodeId, title: resolved.title };
      });
      const updatedSettings = { ...settings, watchedPRs: updatedWatched };
      await saveSettings(updatedSettings);
      // Reflect updates in local reference so subsequent code sees correct ids
      settings.watchedPRs = updatedWatched;
    }

    // Subtractive pass: ignored repos, ignored PRs, ignored authors
    // Watched PRs bypass repo/author ignores — only explicit PR-level ignore applies
    const ignoredRepoSet = new Set((settings.ignoredRepos ?? []).map((r) => r.toLowerCase()));
    const ignoredPRSet = new Set((settings.ignoredPRs ?? []).map((p) => p.id));
    const ignoredAuthorSet = new Set((settings.ignoredAuthors ?? []).map((a) => a.toLowerCase()));
    let allPRs = Array.from(byId.values()).filter((pr) => {
      if (pr.matchedSources.includes("watched")) return !ignoredPRSet.has(pr.id);
      return (
        !ignoredRepoSet.has(pr.repo.toLowerCase()) &&
        !ignoredPRSet.has(pr.id) &&
        !ignoredAuthorSet.has(pr.author.toLowerCase())
      );
    });

    // Reuse cached PRs whose updatedAt didn't change — preserves transient state.
    const prevById = new Map<number, PRData>();
    for (const pr of previousData?.prs ?? []) prevById.set(pr.id, pr);
    allPRs = allPRs.map((pr) => {
      const cached = prevById.get(pr.id);
      if (cached && cached.updatedAt === pr.updatedAt) {
        return {
          ...cached,
          // Always take fresh values for fields that can change independently of updatedAt:
          // state/isInMergeQueue: PR lifecycle events don't always bump updatedAt
          // ciStatus/ciTotal/ciFailed: CI runs are async and don't bump updatedAt
          // mergeable/mergeableState: GitHub recomputes mergeability async (base branch changes, etc.)
          // ciUnavailable: reset here so a past Actions-lookup failure doesn't stick forever —
          // supplementActionsCI (below) re-derives it for any PR still pending/unknown.
          state: pr.state,
          isInMergeQueue: pr.isInMergeQueue,
          ciStatus: pr.ciStatus,
          ciTotal: pr.ciTotal,
          ciFailed: pr.ciFailed,
          ciUnavailable: pr.ciUnavailable ?? false,
          mergeable: pr.mergeable,
          mergeableState: pr.mergeableState,
          matchedSources: pr.matchedSources,
          isReadyToMerge: pr.isReadyToMerge,
          needsAttention: pr.needsAttention,
          attentionReasons: pr.attentionReasons,
        };
      }
      return pr;
    });

    // Client-side scope filter — only when sources drove the queries
    const scopeOrgsLower = settings.orgs.map((o) => o.toLowerCase());
    const scopeReposLower = settings.repos.map((r) => r.toLowerCase());
    const scopeTeamsList = settings.scopeTeams ?? [];
    const scopeAuthorsLower = (settings.scopeAuthors ?? []).map((a) => a.toLowerCase());
    const hasScope =
      scopeOrgsLower.length > 0 ||
      scopeReposLower.length > 0 ||
      scopeTeamsList.length > 0 ||
      scopeAuthorsLower.length > 0;

    function inScope(pr: PRData): boolean {
      if (!hasScope) return true;
      const repoLower = pr.repo.toLowerCase();
      const orgLower = repoLower.split("/")[0];
      if (scopeOrgsLower.includes(orgLower)) return true;
      if (scopeReposLower.includes(repoLower)) return true;
      if (scopeAuthorsLower.includes(pr.author.toLowerCase())) return true;
      if (scopeTeamsList.some((t) => pr.requestedTeams?.includes(t))) return true;
      return false;
    }

    const cutoff = Date.now() - settings.freshnessFilterDays * 24 * 60 * 60 * 1000;
    const prs = allPRs.filter((p) => {
      if (p.matchedSources.includes("watched")) return true;
      return new Date(p.updatedAt).getTime() >= cutoff && (sourceQuals.length === 0 || inScope(p));
    });

    // Supplement pending/unknown CI status via GitHub Actions REST API.
    // Only fires for open, non-draft PRs where GraphQL gave no conclusive answer.
    await supplementActionsCI(settings.pat, prs);

    prs.sort((a, b) => {
      const aScore = sortBucket(a);
      const bScore = sortBucket(b);
      if (aScore !== bScore) return aScore - bScore;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

    // Lightweight rate-limit notice — benign, kept out of the `error` field so it
    // never renders like a hard failure.
    const minRemaining = results
      .map((r) => r.rateLimitRemaining)
      .filter((v): v is number => v != null)
      .reduce((m, v) => (m == null ? v : Math.min(m, v)), null as number | null);
    let warning: string | null = null;
    if (minRemaining != null && minRemaining < 100) {
      warning = `GitHub GraphQL rate limit low (${minRemaining} points remaining)`;
    }

    const teamErrors = Object.keys(teamResolution.errors).length > 0 ? teamResolution.errors : undefined;
    const uniqueFailedLabels = [...new Set(failedLabels)];
    return {
      prs,
      fetchedAt: new Date().toISOString(),
      error: null,
      warning,
      // Explicitly reset on every success (full or partial) — otherwise a single
      // bad cycle would leave the app marked stale forever.
      stale: uniqueFailedLabels.length > 0,
      failedSources: uniqueFailedLabels.length > 0 ? uniqueFailedLabels : undefined,
      teamErrors,
    };
  } catch (err) {
    // Preserve whatever we had — an empty list on failure is what made the app
    // unusable in the first place. fetchedAt keeps describing the age of the
    // (stale) data; lastAttemptAt records when this failed attempt ran.
    return {
      prs: previousData?.prs ?? [],
      fetchedAt: previousData?.fetchedAt ?? new Date().toISOString(),
      lastAttemptAt: new Date().toISOString(),
      error: err instanceof Error ? err.message : String(err),
      stale: true,
    };
  }
}

export function needsAction(pr: PRData): boolean {
  if (pr.isDraft) return false;
  if (pr.isMine) return pr.needsAttention;
  return pr.myReviewState === null || pr.hasNewCommits;
}

function sortBucket(pr: PRData): number {
  if (pr.isMine && pr.needsAttention) return 0;
  if (!pr.isMine && needsAction(pr)) return 1;
  return 2;
}
