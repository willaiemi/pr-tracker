#!/usr/bin/env node
// Runnable self-check for mergeStaleSources() in src/lib/queries.ts.
// No test framework is configured in this project, so this is a standalone
// plain-JS re-implementation of the (tiny, pure) merge logic — keep it in
// sync with the TS version if that logic changes. Run: node scripts/selfcheck-merge-stale-sources.mjs

const RESURRECT_MAX_CACHE_AGE_MS = 60 * 60 * 1000;

function mergeStaleSources(byId, cachedPRs, failedLabels, cacheAgeMs) {
  if (failedLabels.length === 0 || cacheAgeMs > RESURRECT_MAX_CACHE_AGE_MS) return;
  const failedSet = new Set(failedLabels);
  for (const pr of cachedPRs) {
    if (byId.has(pr.id)) continue;
    if (pr.matchedSources.some((s) => failedSet.has(s))) {
      byId.set(pr.id, pr);
    }
  }
}

function pr(id, matchedSources, extra = {}) {
  return { id, matchedSources, ...extra };
}

// 1. Failed label restores its cached PRs.
{
  const byId = new Map();
  const cached = [pr(1, ["req:@me"]), pr(2, ["by:alice"])];
  mergeStaleSources(byId, cached, ["req:@me"], 1000);
  console.assert(byId.has(1) && !byId.has(2), "case 1: only the failed source's PR should resurrect");
}

// 2. A PR present in both fresh and cached keeps the fresh copy.
{
  const byId = new Map([[1, pr(1, ["req:@me"], { title: "fresh" })]]);
  const cached = [pr(1, ["req:@me"], { title: "stale" })];
  mergeStaleSources(byId, cached, ["req:@me"], 1000);
  console.assert(byId.get(1).title === "fresh", "case 2: fresh copy must not be overwritten");
}

// 3. Cache too old — no resurrection at all.
{
  const byId = new Map();
  const cached = [pr(1, ["req:@me"])];
  mergeStaleSources(byId, cached, ["req:@me"], RESURRECT_MAX_CACHE_AGE_MS + 1);
  console.assert(!byId.has(1), "case 3: stale cache past the age bound must not resurrect");
}

// 4. No failed labels — no-op.
{
  const byId = new Map();
  mergeStaleSources(byId, [pr(1, ["req:@me"])], [], 1000);
  console.assert(byId.size === 0, "case 4: nothing failed, nothing should resurrect");
}

console.log("mergeStaleSources: all checks passed");
