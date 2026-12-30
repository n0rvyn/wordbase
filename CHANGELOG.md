# Changelog

## v1.14.1 (2026-12-27)

### Bug Fixes

- fix(web): serve app artwork locally and handle unavailable images (d30ae36)
- fix(theme): keep saved accent colors readable in dark mode (94def57)
- fix(podcasts): protect episode ownership and sync publication with RSS and static pages (c64e66a)
- fix(posts): keep taxonomy filters strict and post edits atomic (3dac487)

### Features

- feat: add admin theme previews, verified switching and Julian Café alongside Classic (ca31e98)

### Bug Fixes

- fix(deploy): align Caddy template with Julian.Cafe (93a54c9)

### Bug Fixes

- fix(mcp): report unsuccessful post deletions (4af5323)

### Features

- feat(analytics): measure article readership and weekly return (bb06c7a)

### Bug Fixes

- fix(comments): replace refresh request waterfall (cf09b2d)

### Bug Fixes

- fix(apps): publish reviewed phone media and link grouping (0e905c7)

### Bug Fixes

- fix(apps): place desktop portrait media controls beside preview (335e6e6)

### Bug Fixes

- fix(header): apply Julian.Cafe stamp wordmark (5191aea)

### Bug Fixes

- fix(deploy): verify runtime metadata access before API restarts (f745d1f)

### Features

- feat(site): migrate canonical origin to julian.cafe (8cd278d)

### Bug Fixes

- fix(web): align header control order and theme styling (832c7ec)

### Bug Fixes

- fix(web): simplify catalog links and stack phone previews (2d2c094)

### Bug Fixes

- fix(web): align responsive app catalog and integrate media controls (9e8079e)
- fix(deploy): support scoped UI releases without checkpoints (f67dbf6)

### Bug Fixes

- fix(deploy): allow version-only SEO release metadata (96b189c)
- fix(deploy): release SEO output without server checkpoints (a704172)

### Bug Fixes

- fix(seo): align localized metadata and preserve feed identity (c2061a5)

### Features

- feat(admin): redesign dashboard and expose article measurement coverage (abb2b57)

### Bug Fixes

- fix(admin): make dashboard measurements consistent and observable (053292a)

### Features

- feat(admin): edit site identity and public copy from settings (d963c0e)

### Bug Fixes

- fix(meta): restore separate homepage share title and subtitle (ada64ff)

### Bug Fixes

- fix(meta): consolidate homepage share message into its title (29035b4)

### Bug Fixes

- fix(web): give Julian.cafe artwork balanced spacing and solid corners (f3eac21)

### Features

- feat(web): introduce Julian.cafe share identity and corrected app catalog (a4673f1)

### Bug Fixes

- fix(meta): retain page subjects when share summaries are empty (99c483a)

### Features

- feat(media): publish ordered app promos and crop-safe social previews (e52a9ca)

### Bug Fixes

- fix(deploy): wait for managed API readiness after restart (d89a69a)

### Features

- feat(public): release curated portfolio redesign with safe runtime deployment (77b584f)

### Bug Fixes

- fix(wb-apps-sync): discover new App Store apps before syncing; release plugin 1.3.0 (a6044e8)

### Bug Fixes

- fix(web): keep macOS apps out of the /apps showcase band (afc1117)

### Bug Fixes

- fix(web): link the storefront-neutral App Store URL, not the country-locked one (f72e13a)

### Features

- feat(apps): surface "on no storefront" from both sync adapters (1e59a0f)

### Features

- feat(apps): gallery redesign — uncropped screenshots, and stop dropping synced fields (365e5fb)

### Bug Fixes

- fix(podcast): shorten ASR clip to avoid CJK transcription truncation (70e1c31)

### Features

- feat(mcp): standards upgrade — precise schemas, scope-filtered registration, session binding (4ed54e2)

### Features

- feat(seo): rich-result structured data, social meta, image lazy-loading (af716b0)

### Features

- feat(seo): landscape OG social cards for app pages (4253eb2)

### Bug Fixes

- fix(seo): real per-page meta descriptions, OG images, and app titles (0cb858f)

### Features

- feat(analytics): aggregate top-pages by post + add device time-window filter (09ccdf8)
- feat(mcp): taxonomy over MCP — tag/category CRUD + usage counts (8f36518)
- feat(mcp): blog post lifecycle over MCP + scheme-A naming + fix wb-publish no-op (cbc4193)
- feat(search): reader search over SQLite LIKE + MCP post_search (f60c94f)
- feat(scripts): add podcast staging pipeline with integrity gates (a8fdbb1)
- feat(web): add Satori-based OG image renderer for posts (5bb629f)
- feat(mcp): page tools rebuild the site on publish-visibility changes (4737e22)
- feat(pages-route): publish endpoint + rebuild on visibility change (85d5413)
- feat(page-service): slug dedup, publishedAt stamping, status filter (daeef41)
- feat(api): add publishedAt to pages table (cd7561f)
- feat(wb-translate): add wb-translate skill for Claude Code (313a590)
- feat(web): add /en mirror pages for bilingual English navigation (8be9c3f)
- feat(web): add 14 reusable page-body components (29a209e)
- feat(web): wire locale into BaseLayout and add i18n API helpers (b190ee0)
- feat(web): add locale detection and dual-copy T utility (d359f40)
- feat(api): wire i18n router into Hono app (9a99ad7)
- feat(api): add i18n MCP tools — render, pending, put_cache (0f5c401)
- feat(api): add i18n REST routes and service layer (34469aa)
- feat(api): add i18n_cache table and Drizzle migration (925d686)
- feat(i18n): replace all site chrome hardcoded text with <T> lookups across 15 pages (687fe8b)
- feat(i18n): wire i18n into infrastructure — CSS rules, theme prefs, feedback chips, episode-ui, app meta, share + comment components (4e3d1e6)
- feat(i18n): add T.astro dual-copy text component (596f532)
- feat(i18n): add bilingual i18n library with detectLang, t(), applyAttrI18n (1dd8b5b)
- feat(admin): add image upload to post editor with paste/drag support (ed326cf)
- feat(api): add in-process TTL cache for observability read aggregations (8441541)
- feat(seo): SEO-friendly ASCII post slugs with id + legacy 301 fallback (43a9244)
- feat(web): show category's newest post as featured when filtering by category (d9cacbc)
- feat(podcast): per-show Apple Podcasts + Spotify listen links (1b4e685)
- feat(web): per-episode podcast pages with distinct share cards (e12a432)
- feat(web): wire SEO meta, JSON-LD, and RSS feeds into BaseLayout + pages (02936e2)
- feat(web): llms.txt, RSS 2.0, robots.txt, and markdown post endpoints (7fbf791)
- feat(api): site identity endpoint + SEO health snapshot (eca342f)
- feat: share-click analytics + visitor-region map (83d625d)
- feat(api): rank all visited pages in Top pages (b7c7a81)
- feat(web): podcast transcript with playback-synced highlight (#15) (81e174a)
- feat(web): light/dark theme for admin, unified with the front-end token system (616ebd8)
- feat(podcast): per-episode listener feedback (reaction + category + note) (2a69ef9)
- feat(scripts): idempotent podcast episode ingest tool (bf344a8)
- feat(web): Apple-style podcast page — show-header + uniform episode rows (e79004e)
- feat(podcast): expose per-episode fields across import + MCP tools (48ec69f)
- feat(web): add podcast analytics section to ObservabilityPanel (dc4f378)
- feat(api): track podcast downloads and feed polls via /episodes/:idOrSlug/download (911b518)
- feat(mcp): add podcast_analytics tool (42→43) (375f484)
- feat(api): add /api/observability/podcast/* REST endpoints (f04755c)
- feat(api): add podcast_events table and podcast-analytics service (adcbfe7)
- feat(podcast): enrich RSS feed + add update/import MCP tools (aa5e156)
- feat(plugin): add n0rvyn-wordbase marketplace + wordbase plugin (9e70fe8)
- feat(api): expose MCP over HTTP at /api/mcp (stateful Streamable HTTP) (0613ef7)
- feat(api): make MCP server version dynamic from package.json (b5735e5)
- feat(web): add observability link to admin navigation (3a02f93)
- feat(web): add observability dashboard UI (ef5e78c)
- feat(api): wire up observability middleware and routes (09e5ffb)
- feat(api): add observability REST API endpoints (be4e505)
- feat(analytics): add visitor summary and traffic analysis functions (ddda673)
- feat(api): add request metrics middleware and observability service (8d0382c)
- feat(api): add database schema and exports for request metrics (cb13ffb)
- feat(api): add CORS middleware for cross-origin requests in local dev (67087be)
- feat(web): add favicon, apple-touch-icon, og:image + fix site URL (9667f0f)
- feat(api): repo-root-relative ASC key path + .env docs (8848c64)
- feat(api): single project-root .env via zero-dep loader (82c08b3)
- feat(api): add 8 Phase 8 MCP tools (app_update, app_discover, page_*) (532a556)
- feat(api): add publishPage service function (44dc1ba)
- feat(web): add /apps index page for app discovery (d6d28b0)
- feat(web): add accent color system with persistence helpers (7c64240)
- feat(web): add writing article pages and redesigned styles (95e27d8)
- feat(web): add frontend utilities for home, article, and writing views (a38d592)
- feat(api): add app and podcast management routes and services (adb1d2d)
- feat(web): Phase 2 home and article page redesign (5a6912e)
- feat(web): add frontend types and API utilities for apps and podcasts (539d95d)
- feat(api): register MCP tools for podcast and app management (086ce78)
- feat(api): add service layer for podcasts, episodes, and apps (c356f65)
- feat(api): add database tables for podcasts, episodes, and apps (8d89abf)

### Bug Fixes

- fix(podcast): scan episodes/ subdirectory with flat-layout fallback (2218bb5)
- fix(web): keep nav search a centered icon on small screens (28005b0)
- fix(web): Buffer→Uint8Array for OG Response body (ts2345) (03ac340)
- fix(analytics): dedup top-posts by article + bot-filter page-view counts (b43cc6e)
- fix(web): include /en mirror pages in sitemap, RSS, and llms.txt (5a6e672)
- fix(web): align reading measure, kill hover reflow, refine hero spacing (9e5d845)
- fix(web): refine /writing featured post max-widths (d299b51)
- fix(web): wrap podcast eyebrow so trailing listen icons reflow on narrow screens (30f0573)
- fix(analytics): decode percent-encoded CJK paths in admin observability (ddf207b)
- fix(web): refine podcast episode page — drop duplicate notes, collapse summary (612f9a7)
- fix(analytics): count unique visitors by client visitor_id, not proxy-collapsed ip_hash (ab7915b)
- fix(api): download GeoIP DB inside the sandbox-writable data dir (df0f32e)
- fix(web): add publishedAt to Episode type (801a84b)
- fix(web): record real pageviews via client beacon (cf02652)
- fix(web): standing send hint when the podcast feedback note is opened (4cb53ce)
- fix(web): render feedback ack in template so its scoped styles actually apply (89870f9)
- fix(web): make podcast feedback acknowledgment transient, hide control after submit (f5ed62e)
- fix(web): align podcast feedback chips to content column + ease in the settled state (55655a0)
- fix(web): lighten podcast feedback control + remember submissions for 24h (4ad295c)
- fix(scripts): drop audioType from dry-run upload log (f52aa6e)
- fix(web): podcast share card + real episode dates + de-dup share title (cc28264)
- fix(web): mobile podcast hero — album header (icon+title), RSS as bottom CTA (01f26a2)
- fix(web): heavier podcast title + cover/RSS aligned to the content block (33aa837)
- fix(web): podcast hero — distinct spine note + top-aligned cover/subscribe (bd19d29)
- fix(asc): prefer released (READY_FOR_SALE) version for public metadata (9450c4f)
- fix(apps): render macOS app screenshots in a Mac-window frame (c4f23aa)
- fix(mcp): gate podcast_analytics with observability:read to match REST (cda51c5)
- fix(web): route podcast episode audio through download-tracking redirect (8b4797a)
- fix(podcast): point RSS enclosure at /download path to count client plays (3fe1c89)
- fix(web): show the full podcast 简介 in the hero lede (09dba1a)
- fix(podcast): SSRF guard for feed/url fetch + don't clobber show metadata on import (e2a686b)
- fix(mcp): publish handlers trigger a site rebuild (parity with REST) (fa0e938)
- fix(mcp): emit valid tool input schemas (Zod) instead of mis-typed annotations (13a8202)
- fix(blog): publish via Save now stamps publishedAt + rebuilds; live preview; free-text tags (b19319a)
- fix(api): enforce per-route and per-tool API key scopes (#6) (d46bd4c)
- fix(api): allow-list media upload types and sanitize extensions (#6) (de000d8)
- fix(web): escape comment fields before innerHTML to block stored XSS (#6) (ed29781)
- fix(api): enforce App Store ID uniqueness to prevent duplicate app rows (#2) (04c8662)
- fix(web): point client API calls at PUBLIC_SITE_URL, not baked localhost (1ef7c3f)
- fix(deploy): use PathExists+consume for rebuild trigger (578e3eb)
- fix(deploy): decouple site rebuild from the API sandbox (957e013)
- fix(deploy): let API-triggered build write packages/web under sandbox (f0340b7)
- fix(api): ASC webhook handler matches real App Store Connect format (e9b64c7)
- fix(deploy): stop systemd API before build-time temp API (port :4100 conflict) (4e49030)
- fix(web): update footer with real contact links and correct About route (abdbe54)
- fix: use SSH URL for git clone in deploy script (f5c3c8d)

### Performance

- perf(api): add page_views indexes and wrap observability reads with TTL cache (481bda7)

### Refactoring

- refactor(web): use generated OG image as coverImage fallback (32804b3)
- refactor(web): regroup observability admin into Audience/Health/SEO tabs (ead431c)
- refactor(web): migrate 404 page to use NotFoundBody component (5d1a292)
- refactor(web): migrate all 13 pages to use shared body components (383b6c0)
- refactor(web): add i18n render to home and writing data loaders (de83cef)
- refactor(web): reorganize Observability panel for density (c2c7b25)
- refactor(scripts): podcast showNotes carries the summary, not the full transcript (3a4fa46)
- refactor(web): align post layout to design system variables (896327d)
- refactor(web): cleanup post template and add /apps viewall link (1067c0a)
- refactor(web): migrate category, tag, and pagination views to new design (3b81fa1)
- refactor(web): migrate archives, categories, and tags listing to new token system (6937ba3)
- refactor(web): migrate 404 and page layout to new design tokens (d57074f)
- refactor(web): migrate BaseLayout nav to new IA and remove transition aliases (38b8faa)

