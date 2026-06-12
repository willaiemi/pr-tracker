# ADR 0001: Recommend fine-grained PATs; warn on classic

**Status:** Accepted
**Date:** 2026-06-02

## Context

The extension authenticates to GitHub with a personal access token stored in the vault. Until now it has **required a classic PAT** with `repo` + `read:org` scopes and explicitly rejected fine-grained tokens (their `x-oauth-scopes` header is missing).

Classic PATs grant broad, repo-wide write access on everything the user can reach — far more than this read-only extension needs. GitHub has marked classic PATs as legacy and recommends fine-grained tokens for new use cases. Forcing fine-grained-only, however, would break users in orgs that haven't yet enabled fine-grained PAT approval, and would require single-org-resource-owner constraints the current settings model doesn't enforce.

## Decision

Accept **both** classic and fine-grained PATs, but:

1. **Recommend fine-grained** everywhere a token is requested. The "create token" UI link points to the fine-grained creation page; the classic option is a secondary link.
2. **Persistently warn** when a classic token is in use. A non-dismissable banner in the Settings view explains that classic PATs grant broader access than required and recommends switching.
3. **Detect type reliably** via `x-oauth-scopes` header presence on `GET /user` (classic) plus prefix sniff as a fast-path (`ghp_` / `github_pat_`).
4. **Validate appropriately** per type — scope check for classic (existing logic), functional probe for fine-grained.

## Consequences

**Positive**
- No forced migration; existing classic-token installs keep working.
- Fine-grained becomes the documented default; new users land on the safer option.
- The warning keeps least-privilege visible without breaking flows.

**Negative**
- Two validation paths must be maintained.
- Users can ignore the warning indefinitely; the security posture is only as good as user behaviour.

## Alternatives considered

- **Reject classic outright.** Considered and dropped — too aggressive for the single-user context; risks lock-out when fine-grained PAT approval is not enabled at the org level.
- **Auto-migrate on next save.** Not feasible — token creation must happen in GitHub's UI; the extension cannot mint tokens on the user's behalf.
