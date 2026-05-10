import { graphql } from "@octokit/graphql";

type GraphqlClient = typeof graphql;

let _client: GraphqlClient | null = null;
let _pat: string | null = null;

export function getGraphqlClient(pat: string): GraphqlClient {
  if (_client && _pat === pat) return _client;
  _client = graphql.defaults({
    headers: { authorization: `token ${pat}` },
  });
  _pat = pat;
  return _client;
}

export function resetClient(): void {
  _client = null;
  _pat = null;
}
