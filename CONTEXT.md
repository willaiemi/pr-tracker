# Context

Glossary for the PR Tracker browser extension (Chrome and Firefox).

## Terms

### Classic PAT
A GitHub personal access token created at `github.com/settings/tokens` (classic). Identified by the `ghp_` prefix (or 40-char hex for pre-2021 tokens). Carries OAuth-style scopes like `repo` and `read:org`. Surfaces those scopes in the `x-oauth-scopes` response header on any REST call. **Not accepted** by this extension.

### Fine-grained PAT
A GitHub personal access token created at `github.com/settings/personal-access-tokens`. Identified by the `github_pat_` prefix. Scoped to **exactly one resource owner** (a single user or a single organization) and to a chosen set of repositories within that owner. Carries granular per-resource permissions (Metadata, Pull requests, Contents, Actions, Commit statuses, Members) rather than coarse OAuth scopes. Does **not** emit an `x-oauth-scopes` header. **The only accepted token type.**

### Resource owner
The single user or org that a fine-grained PAT is bound to. The token cannot see repositories outside this owner. For this extension, the resource owner is expected to be the Stord org.

### Encrypted PAT
The only thing that ever requires a password. The PAT string is encrypted with AES-GCM using a key derived from the master password via PBKDF2. The ciphertext blob (+ KDF salt) is stored in extension local storage under the `encryptedPat` key. All other app data (settings, cache, github username, team member cache) is stored in plaintext — no password required to read it.

### Session PAT
The decrypted PAT held in extension session storage under the `pat` key for the lifetime of the browser session. Populated by entering the master password on the Unlock screen. Cleared automatically when the browser closes. The background worker and popup both read from this key to make GitHub API calls.

### Master password
The password the user enters to encrypt/decrypt the PAT. It is **never stored** — only used transiently to derive a PBKDF2 key. The extension cannot validate whether the password is "correct" in isolation; it only knows decryption failed when the AES-GCM authentication tag doesn't match.

### Watched PR
A specific PR (by `owner/repo#number`) the user has pinned to always appear in the popup, regardless of whether it would otherwise match their query filters. See `src/popup/WatchPRModal.tsx`.

### Author team
An org team (`org/team-slug`) whose members' authored PRs should be surfaced. Resolved to a member list via `GET /orgs/{org}/teams/{slug}/members`, cached 24h. Requires the token's **Members: Read** org permission.
