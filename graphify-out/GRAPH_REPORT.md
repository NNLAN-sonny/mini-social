# Graph Report - mini-social  (2026-12-24)

## Corpus Check
- 231 files · ~125,610 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 8 file(s) not represented in the graph (top: (none) 3, .example 3, .toml 1)

## Summary
- 837 nodes · 2148 edges · 49 communities (32 shown, 17 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 16 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7
- Community 8
- Community 9
- Community 10
- Community 11
- Community 12
- Community 13
- Community 14
- Community 15
- Community 16
- Community 17
- Community 18
- Community 19
- Community 20
- Community 21
- Community 22
- Community 23
- Community 24
- Community 25
- Community 26
- Community 27
- Community 29
- Community 30
- Community 31
- Community 32
- Community 33

## God Nodes (most connected - your core abstractions)
1. `Button()` - 58 edges
2. `State()` - 35 edges
3. `react` - 33 edges
4. `Input()` - 32 edges
5. `lucide-react` - 28 edges
6. `App()` - 28 edges
7. `SelectField()` - 27 edges
8. `Editor()` - 27 edges
9. `apiRequest()` - 27 edges
10. `public.mini_social_api()` - 25 edges

## Surprising Connections (you probably didn't know these)
- `mini_social.caller()` --reads_from--> `auth.sessions`  [EXTRACTED]
  backend-supabase/supabase/migrations/20261218000200_supabase_api.sql → backend-supabase/supabase/tests/local-platform.sql
- `public.mini_social_api()` --writes_to--> `storage.buckets`  [EXTRACTED]
  backend-supabase/supabase/migrations/20261218000200_supabase_api.sql → backend-supabase/supabase/tests/local-platform.sql
- `public.mini_social_auth_commit()` --writes_to--> `target`  [EXTRACTED]
  backend-supabase/supabase/migrations/20261219000300_accounts.sql → frontend/tsconfig.json
- `public.mini_social_api()` --writes_to--> `target`  [EXTRACTED]
  backend-supabase/supabase/migrations/20261219000300_accounts.sql → frontend/tsconfig.json
- `App()` --indirect_call--> `sessionStatus()`  [INFERRED]
  frontend/src/App.tsx → frontend/src/features/identity/identity.ts

## Import Cycles
- None detected.

## Communities (49 total, 17 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.07
Nodes (55): renderDocument(), documentText(), fromLines(), RichDocument, safeLink(), DatabaseArticleList(), setPage(), updateFilters() (+47 more)

### Community 1 - "Community 1"
Cohesion: 0.05
Nodes (50): dependencies, class-variance-authority@^0.7.1, clsx@^2.1.1, lucide-react@^1.92.0, radix-ui@^1.4.3, react@^19.3.1, react-dom@^19.3.1, react-router@^7.18.7 (+42 more)

### Community 2 - "Community 2"
Cohesion: 0.09
Nodes (41): Alias, endpoint(), Item, Kind, list(), useDatabaseCatalog(), writeCatalog(), Catalog (+33 more)

### Community 3 - "Community 3"
Cohesion: 0.09
Nodes (36): Option, Props, SelectField(), Select(), SelectContent(), SelectContext, SelectIndicator(), SelectItem() (+28 more)

### Community 4 - "Community 4"
Cohesion: 0.10
Nodes (36): ArticleCopyActions(), Modal(), variants, Input(), Account, AccountPage, AccountRequestError, AccountState (+28 more)

### Community 5 - "Community 5"
Cohesion: 0.05
Nodes (44): env, runs-on, steps, cancel-in-progress, group, concurrency, environment, if (+36 more)

### Community 6 - "Community 6"
Cohesion: 0.08
Nodes (21): authAction(), commit(), privileged(), Config, Rpc, createHandler(), Dependencies, Environment (+13 more)

### Community 7 - "Community 7"
Cohesion: 0.16
Nodes (25): ArticleBody(), ArticleSummary(), SectionText(), State(), Button(), ArticleAdminEditor(), ArticleAdminList(), ArchiveDialog() (+17 more)

### Community 8 - "Community 8"
Cohesion: 0.15
Nodes (26): signOut(), postAuth(), ChangePasswordPage(), submit(), LoginPage(), submit(), Account, Attempt (+18 more)

### Community 9 - "Community 9"
Cohesion: 0.11
Nodes (23): richTextVersion, EditorMode, FormErrors, modes, statusLabels, uploadLabels, acceptedExtensions, prepareUpload() (+15 more)

### Community 10 - "Community 10"
Cohesion: 0.15
Nodes (11): mini_social.roles, mini_social.user_roles, mini_social.public_card(), public.mini_social_api(), public.mini_social_api(), mini_social.account_json(), public.mini_social_api(), public.mini_social_auth_commit() (+3 more)

### Community 11 - "Community 11"
Cohesion: 0.15
Nodes (19): article_revisions_one_working, article_revisions_publisher_date, articles_browse, articles_pinned, background_jobs_schedule, background_jobs_unfinished, mini_social.article_revisions, mini_social.articles (+11 more)

### Community 12 - "Community 12"
Cohesion: 0.16
Nodes (18): AttachmentList(), load(), PrivateAttachment(), download(), privateFilePath(), apiRequest(), ApiUser, currentUser() (+10 more)

### Community 13 - "Community 13"
Cohesion: 0.16
Nodes (19): Action, AdminNoticesPage(), labels, NoticeDialog(), submit(), buildIncident(), dateTime, fiveCodes (+11 more)

### Community 14 - "Community 14"
Cohesion: 0.11
Nodes (9): attachments_by_article_status, mini_social.attachments, mini_social.revision_attachment_refs, mini_social.tags, revision_attachment_refs_by_attachment, mini_social.authoring(), mini_social.editor_json(), mini_social.revision_json() (+1 more)

### Community 15 - "Community 15"
Cohesion: 0.22
Nodes (16): config, tokens, user, Config, createSupabaseTransport(), api(), auth(), changePassword() (+8 more)

### Community 16 - "Community 16"
Cohesion: 0.19
Nodes (13): ArticleCover(), Editor, ImageRef, ArticleNewsCard(), ArticleNewsCardData, publishedTime(), demoCoverFor(), demoCovers (+5 more)

### Community 17 - "Community 17"
Cohesion: 0.17
Nodes (16): cache, foldVietnamese(), highlightText(), loadRecent(), persistRecent(), recentKey(), removeRecent(), SearchArticle (+8 more)

### Community 18 - "Community 18"
Cohesion: 0.15
Nodes (7): mini_social.modules, mini_social.products, mini_social.users, mini_social.caller(), mini_social.supabase_sessions, public.mini_social_api(), mini_social.catalog_api()

### Community 19 - "Community 19"
Cohesion: 0.18
Nodes (15): App(), DatabaseArticleEditor(), DatabaseHistory(), DatabasePublicArticle(), read(), resetCatalog(), expireSession(), readyRole() (+7 more)

### Community 20 - "Community 20"
Cohesion: 0.19
Nodes (15): Archived, articlePath(), Card, Content(), DatabasePublicCatalog(), date(), History(), Label (+7 more)

### Community 21 - "Community 21"
Cohesion: 0.15
Nodes (6): mini_social.revision_tags, revision_tags_by_tag, mini_social.rank(), mini_social.request_windows, mini_social.search_api(), mini_social.search_cursors

### Community 22 - "Community 22"
Cohesion: 0.12
Nodes (16): aliases, components, hooks, lib, ui, utils, iconLibrary, rsc (+8 more)

### Community 23 - "Community 23"
Cohesion: 0.13
Nodes (11): api(), apply, base, candidates, commonHeaders, config, coverNames, project (+3 more)

### Community 24 - "Community 24"
Cohesion: 0.19
Nodes (13): AttachmentSection, AttachmentUploads, readStatus(), Ready, Status, UploadItem, useAttachmentUploads(), add() (+5 more)

### Community 25 - "Community 25"
Cohesion: 0.20
Nodes (10): dependencies, @supabase/supabase-js@^2.120.1, engines, node, name, private, scripts, test (+2 more)

### Community 26 - "Community 26"
Cohesion: 0.29
Nodes (10): delay(), Editor(), addAttachment(), change(), submit(), transfer(), updateAttachment(), FieldError() (+2 more)

### Community 27 - "Community 27"
Cohesion: 0.18
Nodes (10): compilerOptions, jsx, module, moduleResolution, noEmit, paths, skipLibCheck, strict (+2 more)

### Community 30 - "Community 30"
Cohesion: 0.29
Nodes (6): compilerOptions, lib, strict, fmt, semiColons, singleQuote

### Community 31 - "Community 31"
Cohesion: 0.62
Nodes (6): noticeTime(), usePublicNotices(), ArticleIncident(), HomeNotices(), NoticeList(), PublicNoticesPage()

### Community 32 - "Community 32"
Cohesion: 0.29
Nodes (4): DemoState, Scenario, scenarios, ViewMode

### Community 33 - "Community 33"
Cohesion: 0.33
Nodes (3): auth.sessions, auth.users, storage.buckets

## Knowledge Gaps
- **17 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `createSupabaseTransport()` connect `Community 15` to `Community 12`?**
  _High betweenness centrality (0.050) - this node is a cross-community bridge._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.07163461538461538 - nodes in this community are weakly interconnected._
- **Why does `Button()` connect `Community 7` to `Community 0`, `Community 2`, `Community 3`, `Community 4`, `Community 8`, `Community 9`, `Community 13`, `Community 17`, `Community 19`, `Community 20`, `Community 24`, `Community 26`?**
  _High betweenness centrality (0.044) - this node is a cross-community bridge._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.05224963715529753 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Community 4` to `Community 0`, `Community 1`, `Community 2`, `Community 3`, `Community 7`, `Community 8`, `Community 9`, `Community 12`, `Community 13`, `Community 16`, `Community 17`, `Community 19`, `Community 20`, `Community 24`?**
  _High betweenness centrality (0.043) - this node is a cross-community bridge._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.08941176470588236 - nodes in this community are weakly interconnected._
- **Should `Community 3` be split into smaller, more focused modules?**
  _Cohesion score 0.08599290780141844 - nodes in this community are weakly interconnected._