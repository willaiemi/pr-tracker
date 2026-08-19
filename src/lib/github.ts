import { graphql, GraphqlResponseError } from "@octokit/graphql";

type GraphqlClient = typeof graphql;

let _client: GraphqlClient | null = null;
let _pat: string | null = null;

const RETRYABLE_STATUSES = new Set([500, 502, 503, 504]);
const RATE_LIMIT_STATUSES = new Set([403, 429]);
const MAX_ATTEMPTS = 2;
const BACKOFF_MS = 500;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function retryAfterMs(err: unknown): number | null {
  // octokit request errors expose the response headers on `err.response.headers`
  const headers = (err as { response?: { headers?: Record<string, string> } } | undefined)?.response
    ?.headers;
  const raw = headers?.["retry-after"];
  if (!raw) return null;
  const seconds = Number(raw);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : null;
}

/**
 * Wraps a graphql client so transient failures (network drops, 5xx) are retried
 * once before surfacing to the caller. Does NOT retry GraphqlResponseError — it
 * carries partial `data` that isForbiddenContextsOnly-style fallbacks depend on,
 * and it means the request already succeeded at the HTTP level. Rate limits
 * (403/429) are only retried when GitHub sends a `retry-after` header, and we
 * wait exactly that long — blind retries on a shared, already-parallel fetch
 * would make a secondary rate limit worse, not better.
 */
function withRetry(client: GraphqlClient): GraphqlClient {
  const wrapped = (async (...args: Parameters<GraphqlClient>) => {
    let lastErr: unknown;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        return await client(...args);
      } catch (err) {
        lastErr = err;
        const status = (err as { status?: number } | undefined)?.status;
        const isNetworkError = status === undefined;
        const isRetryableStatus = status !== undefined && RETRYABLE_STATUSES.has(status);
        const isRateLimit = status !== undefined && RATE_LIMIT_STATUSES.has(status);
        const isGraphqlResponseError = err instanceof GraphqlResponseError;

        if (isGraphqlResponseError || attempt === MAX_ATTEMPTS) throw err;

        if (isRateLimit) {
          const wait = retryAfterMs(err);
          if (wait == null) throw err; // no retry-after — don't guess, don't pile on
          await sleep(wait);
          continue;
        }
        if (isNetworkError || isRetryableStatus) {
          await sleep(BACKOFF_MS);
          continue;
        }
        throw err;
      }
    }
    throw lastErr;
  }) as GraphqlClient;
  return wrapped;
}

export function getGraphqlClient(pat: string): GraphqlClient {
  if (_client && _pat === pat) return _client;
  const base = graphql.defaults({
    headers: { authorization: `token ${pat}` },
  });
  _client = withRetry(base);
  _pat = pat;
  return _client;
}

export function resetClient(): void {
  _client = null;
  _pat = null;
}
