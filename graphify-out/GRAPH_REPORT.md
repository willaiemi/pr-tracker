# Graph Report - .  (2026-05-09)

## Corpus Check
- Corpus is ~15,523 words - fits in a single context window. You may not need a graph.

## Summary
- 105 nodes · 185 edges · 20 communities (9 shown, 11 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 3 edges (avg confidence: 0.85)
- Token cost: 168,714 input · 0 output

## Community Hubs (Navigation)
- [[_COMMUNITY_GraphQL Client & PR Data Building|GraphQL Client & PR Data Building]]
- [[_COMMUNITY_Background Worker & Display Mode|Background Worker & Display Mode]]
- [[_COMMUNITY_PR Row Badges|PR Row Badges]]
- [[_COMMUNITY_Auth & Cached Data|Auth & Cached Data]]
- [[_COMMUNITY_Settings-Triggered Refetch|Settings-Triggered Refetch]]
- [[_COMMUNITY_Theme & App Bootstrap|Theme & App Bootstrap]]
- [[_COMMUNITY_CSS Tooling Config|CSS Tooling Config]]
- [[_COMMUNITY_PR Fetch & Derivation|PR Fetch & Derivation]]
- [[_COMMUNITY_Icon 16px|Icon 16px]]
- [[_COMMUNITY_Icon 48px|Icon 48px]]
- [[_COMMUNITY_Flame Motif|Flame Motif]]
- [[_COMMUNITY_Icon 128px|Icon 128px]]
- [[_COMMUNITY_Octocat Silhouette|Octocat Silhouette]]
- [[_COMMUNITY_Flame Overlay|Flame Overlay]]
- [[_COMMUNITY_Logo Composition|Logo Composition]]
- [[_COMMUNITY_Logo Background|Logo Background]]
- [[_COMMUNITY_Logo Flame Detail|Logo Flame Detail]]

## God Nodes (most connected - your core abstractions)
1. `fetchAllPRs()` - 12 edges
2. `Chrome Storage helpers` - 10 edges
3. `buildPRData()` - 9 edges
4. `Settings` - 8 edges
5. `Popup App component` - 8 edges
6. `needsAction()` - 7 edges
7. `getSettings()` - 7 edges
8. `PRData` - 7 edges
9. `Background Service Worker` - 6 edges
10. `SettingsView component` - 6 edges

## Surprising Connections (you probably didn't know these)
- `Chrome MV3 Manifest` --references--> `Popup index.html`  [EXTRACTED]
  manifest.config.ts → src/popup/index.html
- `Tailwind Config` --shares_data_with--> `PostCSS Config`  [INFERRED]
  tailwind.config.js → postcss.config.js
- `Vite + CRX Build Config` --references--> `Chrome MV3 Manifest`  [EXTRACTED]
  vite.config.ts → manifest.config.ts
- `Chrome MV3 Manifest` --references--> `Background Service Worker`  [EXTRACTED]
  manifest.config.ts → src/background/index.ts
- `Chrome MV3 Manifest` --implements--> `Popup vs Sidebar display mode`  [EXTRACTED]
  manifest.config.ts → src/background/index.ts

## Hyperedges (group relationships)
- **Refresh data flow: popup/alarm triggers background fetch which writes cache** — popup_app, background_refresh, lib_queries_fetchallprs, concept_cacheddata_storage, concept_refresh_message [EXTRACTED 1.00]
- **Per-PR enrichment derivation pipeline** — lib_queries_search_query, lib_queries_buildprdata, lib_queries_derive_ci, lib_queries_derive_newcommits, lib_types_prdata [EXTRACTED 1.00]
- **Settings sync triggers selective refetch & display-mode changes** — popup_settingsview, concept_settings_storage, background_index, background_fetch_affecting_keys, background_applydisplaymode [EXTRACTED 1.00]

## Communities (20 total, 11 thin omitted)

### Community 0 - "GraphQL Client & PR Data Building"
Cohesion: 0.11
Nodes (18): getGraphqlClient(), GraphqlClient, buildPRData(), deriveCi(), deriveNewCommitCount(), GqlClient, GqlContextNode, GqlPullRequest (+10 more)

### Community 1 - "Background Worker & Display Mode"
Cohesion: 0.16
Nodes (22): applyDisplayMode(), FETCH_AFFECTING_KEYS allowlist, Background Service Worker, refresh(), scheduleAlarm(), SettingsView(), chrome.storage.local cachedData channel, Popup vs Sidebar display mode (+14 more)

### Community 2 - "PR Row Badges"
Cohesion: 0.19
Nodes (14): PRRow(), timeAgo(), ApprovalsBadge(), CIBadge(), ciIcons, MergeabilityBadge(), MyReviewBadge(), NewCommitsBadge() (+6 more)

### Community 3 - "Auth & Cached Data"
Cohesion: 0.3
Nodes (8): getMyLogin(), getAuthenticatedUser(), getCachedData(), saveSettings(), setAuthenticatedUser(), CachedData, DEFAULT_SETTINGS, Settings

### Community 4 - "Settings-Triggered Refetch"
Cohesion: 0.39
Nodes (7): applyDisplayMode(), FETCH_AFFECTING_KEYS, needsRefetch, refresh(), scheduleAlarm(), getSettings(), setCachedData()

### Community 5 - "Theme & App Bootstrap"
Cohesion: 0.5
Nodes (4): applyTheme(), mql, onSystemChange(), queryClient

## Knowledge Gaps
- **32 isolated node(s):** `FETCH_AFFECTING_KEYS`, `needsRefetch`, `mql`, `queryClient`, `reviewLabels` (+27 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **11 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `needsAction()` connect `Background Worker & Display Mode` to `GraphQL Client & PR Data Building`, `Auth & Cached Data`, `Settings-Triggered Refetch`?**
  _High betweenness centrality (0.072) - this node is a cross-community bridge._
- **Why does `fetchAllPRs()` connect `Background Worker & Display Mode` to `GraphQL Client & PR Data Building`, `Auth & Cached Data`, `Settings-Triggered Refetch`?**
  _High betweenness centrality (0.072) - this node is a cross-community bridge._
- **Why does `Chrome Storage helpers` connect `Background Worker & Display Mode` to `Auth & Cached Data`?**
  _High betweenness centrality (0.065) - this node is a cross-community bridge._
- **What connects `FETCH_AFFECTING_KEYS`, `needsRefetch`, `mql` to the rest of the system?**
  _32 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `GraphQL Client & PR Data Building` be split into smaller, more focused modules?**
  _Cohesion score 0.11 - nodes in this community are weakly interconnected._