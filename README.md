# Wordbase

An AI-native blog management system with full MCP (Model Context Protocol) support. Built to replace WordPress with a modern stack that AI tools can manage autonomously.

**Live:** [blog.norvyn.com](https://blog.norvyn.com)

## Architecture

```
                    ┌─────────────────────┐
                    │       Caddy         │
                    │  TLS + Reverse Proxy│
                    └────┬──────────┬─────┘
                         │          │
              /api/*     │          │  /*
                         ▼          ▼
              ┌──────────────┐  ┌──────────┐
              │  Hono API    │  │ Astro SSG│
              │  (Node.js)   │  │  (HTML)  │
              │  Port 4100   │  │  dist/   │
              ├──────────────┤  └──────────┘
              │  MCP Server  │
              │  (stdio)     │
              ├──────────────┤
              │   SQLite     │
              │   blog.db    │
              └──────────────┘
```

| Layer | Technology |
|-------|-----------|
| Frontend | Astro 4 SSG, Tailwind CSS, Preact |
| Backend | Hono, TypeScript, Node.js |
| Database | SQLite + Drizzle ORM |
| MCP | @modelcontextprotocol/sdk (stdio) |
| Proxy | Caddy (auto HTTPS) |
| Auth | API Key (prefix + bcrypt) |

## Project Structure

```
wordbase/
├── packages/
│   ├── api/                    # Backend API + MCP server
│   │   ├── src/
│   │   │   ├── routes/         # REST API endpoints
│   │   │   ├── services/       # Business logic
│   │   │   ├── middleware/     # Auth, redirects, error handling
│   │   │   ├── mcp/           # MCP server + 68 tools
│   │   │   ├── cli/           # API key management CLI
│   │   │   └── db/            # Drizzle schema + migrations
│   │   └── data/
│   │       ├── blog.db        # SQLite database
│   │       └── uploads/       # Media files (YYYY/MM/)
│   └── web/                   # Astro frontend
│       ├── src/
│       │   ├── pages/         # Blog pages (SSG)
│       │   │   ├── admin/     # Admin panel
│       │   │   ├── posts/     # Post detail pages
│       │   │   ├── categories/
│       │   │   ├── tags/
│       │   │   └── page/      # Pagination
│       │   ├── components/    # Astro + Preact components
│       │   ├── layouts/       # BaseLayout, AdminLayout
│       │   └── lib/           # API client, utilities
│       └── dist/              # Build output (served by Caddy)
├── scripts/                   # Migration + utility scripts
└── deploy/                    # systemd, Caddy configs, setup script
```

## Quick Start

### Prerequisites

- Node.js compatible with the frozen dependencies (currently 20.x or 22–25; Node 18 is unsupported)
- pnpm

### Configuration (`.env`)

All config lives in **one git-ignored `.env` at the project root** (copy `.env.example`). It's loaded automatically at startup (API / CLI / MCP / migrate) regardless of cwd; on the server, systemd reads the same file via `EnvironmentFile`. Do **not** create a separate `packages/api/.env`.

```bash
cp .env.example .env
pnpm --filter api cli key:create admin   # prints a key → paste into .env as WORDBASE_API_KEY
```

| Variable | Required | What it is / how to get it |
|---|---|---|
| `WORDBASE_API_KEY` | **yes** | Auth for the REST API + MCP server. Mint with `pnpm --filter api cli key:create <name>`. |
| `WORDBASE_DB_PATH` | no | SQLite path (default `./data/blog.db`). |
| `SITE_URL` | no | Public site origin, e.g. `https://norvyn.com`. |
| `ASC_KEY_ID` | for app sync | App Store Connect API **Key ID** — ASC → *Users and Access → Integrations → App Store Connect API*. |
| `ASC_ISSUER_ID` | for app sync | The **Issuer ID** on that same ASC API-keys page. |
| `ASC_PRIVATE_KEY_PATH` | for app sync | Path to the downloaded `.p8`. **Relative paths anchor to the repo root** — just drop the file in `asc_keys/` and set `asc_keys/AuthKey_XXXX.p8` (works on every machine + the server, no per-env edits). Absolute paths also work. |
| `ASC_WEBHOOK_SECRET` | optional | Only if wiring the ASC webhook (leave unset otherwise). |

The `ASC_*` vars are only needed for `app_sync` / `app_discover` (pulling App Store metadata); blog/podcast/pages work without them. The `asc_keys/*.p8` file is git-ignored — copy it to the server separately: `scp -r asc_keys <server>:/var/www/wordbase/`.

### Development

```bash
# Install dependencies
pnpm install

# Start API server (port 4100)
cd packages/api && pnpm dev

# Start frontend dev server (port 4321)
cd packages/web && pnpm dev

# Create an API key
cd packages/api && pnpm cli key:create admin
```

### Build

```bash
# Build API (TypeScript → JavaScript)
cd packages/api && pnpm build

# Build frontend (requires API running for data fetch)
cd packages/web && pnpm build
```

Static builds copy Apple-hosted app icons and screenshots into the selected output directory under `/app-art/`. A URL-keyed cache in `packages/web/.app-art-cache/` avoids repeated downloads. The original catalog and import proposals stay unchanged. If an uncached download fails, the build logs a warning and retains the source URL. The page falls back to initials or the visible app name if the image fails to load.

## REST API

All endpoints at `/api/*`. Auth via `Authorization: Bearer <api-key>`.

| Endpoint | Method | Auth | Description |
|----------|--------|------|-------------|
| `/api/posts` | GET | No | List posts (status, category, tag, search). Unknown term slugs return an empty list. |
| `/api/posts/:slug` | GET | No | Get post by ID or slug |
| `/api/posts` | POST | Yes | Create post |
| `/api/posts/:id` | PUT | Yes | Update post |
| `/api/posts/:id` | DELETE | Yes | Delete post |
| `/api/posts/:id/publish` | POST | Yes | Publish post |
| `/api/posts/:id/archive` | POST | Yes | Archive post |
| `/api/categories` | GET/POST | GET:No, POST:Yes | Category CRUD |
| `/api/tags` | GET/POST | GET:No, POST:Yes | Tag CRUD |
| `/api/pages` | GET | No | List pages (filter: status) |
| `/api/pages/:idOrSlug` | GET | No | Get page by ID or slug |
| `/api/pages` | POST | Yes | Create page |
| `/api/pages/:id` | PUT | Yes | Update page |
| `/api/pages/:id` | DELETE | Yes | Delete page |
| `/api/pages/:id/publish` | POST | Yes | Publish page (rebuilds the site) |
| `/api/media` | GET/POST/DELETE | Yes | Media upload + library |
| `/api/posts/:id/comments` | GET | No | List approved comments |
| `/api/posts/:id/comments` | POST | No | Submit comment (pending) |
| `/api/comments` | GET | Yes | Global moderation queue with post titles (`comments:read`; status defaults to pending; page ≥ 1; limit 1–100, default 50) |
| `/api/comments/:id/approve` | POST | Yes | Approve comment |
| `/api/comments/:id/spam` | POST | Yes | Mark spam |
| `/api/analytics/pageview` | POST | No | Record page view (auto geo-tags visitor country via GeoLite2) |
| `/api/analytics/article-engagement` | POST | No | Record a qualifying read once using the reading token issued for a published article pageview |
| `/api/analytics/share` | POST | No | Record a share-button click (`{ path, target }`, target ∈ x/wechat/copy/native) |
| `/api/analytics/overview` | GET | Yes | Traffic overview |
| `/api/observability/*` | GET | Yes | Admin panel data — `visits` · `trends` · `top-pages` · `referrers` · `shares` · `regions` · `devices` · `requests` · `system` (all `observability:read`) |
| `/api/settings/themes` | GET/POST | Yes | [List themes or request a preview or activation](docs/themes.md) |
| `/api/settings/themes/preview` | GET | Yes | Private preview page by job ID and path |
| `/api/settings` | GET/PUT | Yes | Site settings |
| `/api/build/trigger` | POST | Yes | Trigger Astro rebuild |
| `/api/build/status` | GET | Yes | Build status |
| `/api/redirects` | GET/POST/DELETE | Yes | URL redirect management |

### Curated Apple imports

App content is maintained by hand. The existing sync endpoints, including webhooks and scheduled refreshes, now prepare suggestions without modifying displayed apps. Review with `GET /api/apps/imports` (optional `appId`), or `GET /api/apps/imports/:id`; these require `apps:write` authorization. Apply/reject with `POST /api/apps/imports/:id/review` and `{ "reviewToken": "<from readback>", "action": "apply", "fields": ["version", "icon"] }`. Only selected server-stored differences are accepted. Seven-day expiry, a complete row hash and an atomic transaction protect concurrent edits; rejected/stale proposals never write catalog values. Applying to a published app queues a build.

`app_imports` is an additive table created by the existing `db:migrate`/startup initializer. Existing app rows, IDs, URLs and content remain intact. Rollback may leave the unused table in place; do not drop it or restore the entire database over newer editorial content. **Older code re-enables automatic sync**, so isolate old sync/webhook/cron paths when rolling back the API; rolling back only the static frontend leaves curated protection active.

## MCP Server

72 tools for AI-powered content management (posts · taxonomy · media · comments · analytics · podcast · apps · companion pages · settings · observability · i18n) via the MCP stdio protocol. An MCP client discovers the full, authoritative tool list at runtime via `tools/list`; the tables below mirror it for quick reference.

### Setup (Claude Desktop)

Add to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "wordbase": {
      "command": "node",
      "args": ["/path/to/wordbase/packages/api/dist/mcp/server.js"],
      "env": {
        "WORDBASE_API_KEY": "your-api-key"
      }
    }
  }
}
```

For development (without compiling):

```json
{
  "mcpServers": {
    "wordbase": {
      "command": "npx",
      "args": ["tsx", "/path/to/wordbase/packages/api/src/mcp/server.ts"],
      "env": {
        "WORDBASE_API_KEY": "your-api-key"
      }
    }
  }
}
```

Mint a key with `pnpm --filter api cli key:create <name>` (printed once). The server validates `WORDBASE_API_KEY` at startup; all tools run under that key's identity.

### Available Tools

**Posts (9)**

| Tool | Description |
|------|------------|
| `post_list` | List posts with filtering (status, category, tag, search) |
| `post_get` | Get post by ID or slug (returns tags and categories) |
| `post_search` | Full-text search published posts (LIKE; returns title + snippet) |
| `post_create` | Create a new post (Markdown; supports categoryIds/tagIds) |
| `post_update` | Update post editorial fields (title/content/slug/excerpt/status/tagIds/categoryIds) |
| `post_publish` | Publish a draft post (idempotent; stamps publishedAt; rebuilds) |
| `post_archive` | Archive a post (rebuilds only if previously published) |
| `post_delete` | Delete a post (rebuilds only if previously published) |
| `post_update_meta` | Update post SEO metadata (description / og:title / og:image) |

**Media (5)**

| Tool | Description |
|------|------------|
| `media_list` | List media library |
| `media_get` | Get a media item by id |
| `media_upload` | Upload a file (base64 encoded) |
| `media_upload_from_url` | Fetch a file server-side from a URL and store it (no base64 payload; used for large audio) |
| `media_delete` | Delete media item |

**Comments (4)**

| Tool | Description |
|------|------------|
| `comment_list` | List comments (filter by status) |
| `comment_moderate` | Approve, spam, or trash a comment |
| `comment_reply` | Reply to a comment |
| `comment_delete` | Delete a comment |

**Analytics / build / redirects (4)**

| Tool | Description |
|------|------------|
| `analytics_query` | Blog analytics — `sections` picks any of `overview` / `top_posts` / `trends` / `content_stats` (default: all) |
| `build_trigger` | Trigger Astro site rebuild |
| `build_status` | Check build status |
| `redirect_manage` | List, create, or delete URL redirects |

**Podcast (16)**

| Tool | Description |
|------|------------|
| `podcast_list_shows` | List podcast shows |
| `podcast_get_show` | Get a show by id |
| `podcast_create_show` | Create a podcast show |
| `podcast_update_show` | Update a show |
| `podcast_publish_show` | Publish a show |
| `podcast_delete_show` | Delete a show (rebuilds only if previously published) |
| `podcast_list_episodes` | List episodes for a show |
| `podcast_get_episode` | Get an episode by id |
| `podcast_create_episode` | Create an episode |
| `podcast_update_episode` | Update an episode. First publication fills a missing date. Changes to or from published refresh the site. |
| `podcast_upload_audio_from_url` | Fetch episode audio server-side from a URL and store it (no base64 payload) |
| `podcast_publish_episode` | Publish an episode (triggers a rebuild) |
| `podcast_delete_episode` | Delete an episode (rebuilds only if previously published) |
| `podcast_import_feed` | Import episodes from an external RSS feed. A GUID or external key owned by a different show blocks the import. |
| `podcast_analytics` | Podcast download/subscriber analytics |
| `podcast_get_feedback` | Read listener feedback for an episode |

**Apps (10)**

| Tool | Description |
|------|------------|
| `app_list` | List app landing pages (filter by status) |
| `app_get` | Get an app by id |
| `app_create` | Create an app landing page |
| `app_publish` | Publish an app landing page |
| `app_update` | Edit curated app copy, icon, screenshots, display metadata, features, links and ordering |
| `app_delete` | Delete an app (rebuilds only if previously published) |
| `app_discover` | Discover apps from App Store Connect — creates draft rows for new ones (no sync, no publish, no ASC write-back) |
| `app_import_list` | Read persisted before/after proposals and review tokens |
| `app_import_review` | Apply explicitly approved fields or reject a proposal; stale reviews fail; published applications rebuild |
| `app_sync` | Prepare Apple metadata review proposals only; never modifies display content or rebuilds. `id` selects one app; omit for all |

**Companion pages (6)** — privacy / terms / help / support / changelog, served at public `/{slug}` URLs

| Tool | Description |
|------|------------|
| `page_list` | List companion pages |
| `page_get` | Get a page by id or slug |
| `page_create` | Create a companion page (Markdown). Use a `<app>-<type>` slug; optional `app` arg stamps `meta.appId` for app↔page association |
| `page_update` | Update a page |
| `page_delete` | Delete a page |
| `page_publish` | Publish a page (run a build afterward to render it at its public URL) |

A companion page has one authored source (Chinese) at `/{slug}`. The `/en/{slug}` twin is this site's translation-memory rendition of that same source — it falls back to the Chinese body where no rendition exists, and only human-reviewed blocks (`i18n_put_cache`) are real English. It is **not** an App Store Connect English localization. (`/en/apps/*` is the opposite case: that English comes from the store listing via `meta.i18n.en`.) **The URL submitted to App Store Connect is always the bare `/{slug}` — never an `/en/` URL, in any locale.**

**Taxonomy (10)** — tags & categories, scoped per-term. `tag_create` is create-or-attach (idempotent); `category_create` is not — repeating a slug returns an error result.

| Tool | Description |
|------|------------|
| `tag_list` | List all tags with usage count |
| `tag_get` | Get a tag by id |
| `tag_create` | Create a tag (or return the existing one if the slug already exists) |
| `tag_update` | Rename or re-slug a tag; rebuilds the site only when the tag is attached to a published post |
| `tag_delete` | Delete a tag (cascades the post↔tag junction); rebuilds only when the tag was on a published post |
| `category_list` | List all categories with usage count |
| `category_get` | Get a category by id |
| `category_create` | Create a category (CJK-aware slug; non-idempotent on slug collision) |
| `category_update` | Rename or re-slug a category; rebuilds the site only when the category is attached to a published post |
| `category_delete` | Delete a category (cascades the post↔category junction); rebuilds only when the category was on a published post |

**Settings (2)**

| Tool | Description |
|------|------------|
| `settings_get_themes` | Read installed, active and previous themes and current job |
| `settings_request_theme` | Queue preview or activation, then check completion |
| `settings_get_site` | Get site identity (title/description/author/email/github) |
| `settings_update_site` | Update site identity fields (rebuilds — site identity feeds every page's meta) |

**Observability (1)**

| Tool | Description |
|------|------------|
| `observability_query` | Site observability — `section` covers visits/trends/top-pages/referrers/shares/regions/devices/content/requests/system/seo-health and the podcast summary/trends/top-episodes/episodes/clients views. (`top_posts` lives on `analytics_query` instead, to avoid two paths reading the same data.) |

**i18n (3)**

| Tool | Description |
|------|------------|
| `i18n_render` | Render a source block through the translation-memory cache |
| `i18n_pending` | List source blocks with no rendition yet for a target language |
| `i18n_put_cache` | Write back translated blocks (human-edited renditions are protected from AI overwrite) |

**Merging / mojibake cleanup:** there is no dedicated merge tool — it is a session-orchestrated workflow (`tag_list` → `post_list` filter by source tag → `post_update` reassign `tagIds` → `tag_delete` source). See the [blog MCP parity dev-guide](docs/06-plans/2026-06-18-blog-mcp-parity-dev-guide.md) Phase 3 for the full SOP.

## AI Integration Architecture

This system is designed from the ground up for AI management. Three interfaces provide the same capabilities at different levels:

```
AI Agent (Claude, GPT, etc.)
    │
    ├── MCP (stdio) ──→ packages/api/src/mcp/server.ts
    │                     └── tools.ts (68 tools)
    │                           └── imports from services/*
    │
    ├── REST API ─────→ packages/api/src/routes/*
    │                     └── also imports from services/*
    │
    └── Admin UI ─────→ packages/web/src/pages/admin/*
                          └── calls REST API via fetch
```

**The core principle:** MCP tools and REST API routes are thin wrappers around the same service layer (`packages/api/src/services/`). All business logic lives in services; routes and tools are just input/output adapters.

### Key Files for AI Development

| What | Where | When to touch |
|------|-------|---------------|
| MCP tool definitions | `packages/api/src/mcp/tools.ts` | Adding/modifying AI capabilities |
| MCP server entry | `packages/api/src/mcp/server.ts` | Auth, transport, startup |
| Service layer | `packages/api/src/services/*.service.ts` | Business logic changes |
| REST routes | `packages/api/src/routes/*.ts` | HTTP API changes |
| DB schema | `packages/api/src/db/schema.ts` | Data model changes |
| Auth middleware | `packages/api/src/middleware/auth.ts` | `authMiddleware` (Hono middleware) + `validateBearerToken` (reusable function) |
| Type definitions | `packages/api/src/types.ts` | `AppEnv`, `AuthContext` |

### Adding a New MCP Tool

1. Add the business logic in the appropriate service file (`packages/api/src/services/`)
2. Register the tool in `packages/api/src/mcp/tools.ts`:

```typescript
server.tool(
  'domain_your_tool_name',      // Name after the domain it acts on (post_, media_, podcast_, app_, page_, ...)
  'Description for AI agents',   // This is what the AI sees
  {                               // Input schema — a PropDescriptor map (packages/api/src/mcp/schema.ts),
                                   // compiled to a Zod shape by buildInputSchema(); NOT a raw Zod shape.
    param1: { type: 'string', required: true, description: 'What this param does' },
  },
  async (args: Record<string, unknown>) => {
    const result = await yourService.doSomething(args.param1 as string);
    return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
  },
  { title: 'Your Tool Name', annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false } },
);
```

Also add a `TOOL_SCOPES` entry for the new tool name — the wrapper throws at registration time if it's missing (deny-by-default).

3. If the tool needs a REST counterpart, add a route in `packages/api/src/routes/`
4. Both tool and route import from the same service function

### Adding a New REST Endpoint

1. Create or update service in `packages/api/src/services/`
2. Create route file in `packages/api/src/routes/`:

```typescript
import { Hono } from 'hono';
import { authMiddleware } from '../middleware/index.js';
import type { AppEnv } from '../types.js';

export const myRouter = new Hono<AppEnv>();

myRouter.get('/', authMiddleware, async (c) => { /* ... */ });
```

3. Mount in `packages/api/src/app.ts`: `app.route('/api/my-route', myRouter)`
4. All Hono instances must use `new Hono<AppEnv>()` for auth typing

### Content Lifecycle (AI Workflow)

```
AI creates post via MCP          User writes in admin UI
  post_create ──┐              POST /api/posts ──┐
                     ▼                                ▼
              postService.createPost()
                     │
                     ▼
              SQLite (blog.db)
                     │
              post_publish / POST /api/posts/:id/publish
                     │
                     ▼
              build_trigger / POST /api/build/trigger
                     │
                     ▼
              Astro rebuild (shell spawn)
                     │
                     ▼
              Static HTML in dist/ → served by Caddy
```

### Conventions

- **IDs**: nanoid (not auto-increment, not UUID)
- **Timestamps**: Unix seconds (not milliseconds)
- **Content format**: Markdown (stored raw, rendered at build/display time)
- **Error responses**: `{ error: { code: string, message: string } }`
- **Auth**: Bearer token in `Authorization` header; public endpoints (pageview, comment submit, published post reads) need no auth
- **MCP auth**: `WORDBASE_API_KEY` environment variable, validated against DB on startup
- **Static site**: Astro SSG; data fetched from API at build time; comments load client-side at runtime

## Admin Panel

Web-based admin at `/admin`. Login with API key.

- **Dashboard** — Post count, pending comments, page views
- **Post Editor** — Markdown with live preview, categories, tags, cover image
- **Media Library** — Upload, browse, delete files
- **Comments** — Moderate (approve/spam/delete)
- **Categories & Tags** — CRUD management
- **Settings** — Site title, description, social links

## Deployment

### Server Requirements

- Node.js compatible with the frozen dependencies (currently 20.x or 22–25; Node 18 is unsupported)
- Caddy (or any reverse proxy)
- systemd (for service management)

### Deploy

```bash
# From local machine
ssh your-server 'bash -s' < deploy/setup.sh
```

The setup script handles Wordbase source, dependencies, builds, database initialization and Wordbase systemd services. Caddy/web-server configuration is owner-managed: a config difference stops with manual instructions, without applying the change or restarting shared Caddy.

### Upload Migrated Data

```bash
scp packages/api/data/blog.db server:/var/www/wordbase/packages/api/data/
rsync -av packages/api/data/uploads/ server:/var/www/wordbase/packages/api/data/uploads/
```

### WordPress Migration

```bash
# Prerequisites: SSH tunnel to WordPress MySQL
ssh -L 3307:localhost:3306 your-server

# Set environment variables
export WP_DB_PASSWORD=your_wp_password

# Run migration
cd packages/api && npx tsx ../../scripts/migrate.ts
```

Migrates: posts (HTML to Markdown via turndown), pages, categories, tags, media (SCP download), comments (with nesting), URL redirects.

## Data Model

12 tables in SQLite:

| Table | Description |
|-------|------------|
| `posts` | Blog posts (Markdown content, status, slug, meta) |
| `categories` | Post categories |
| `tags` | Post tags |
| `post_categories` | Post-category junction |
| `post_tags` | Post-tag junction |
| `comments` | Comments (nested via parent_id, moderation status) |
| `media` | Uploaded files (path, mime, size) |
| `pages` | Static pages (about, etc.) |
| `settings` | Key-value site configuration |
| `page_views` | Analytics (hashed IP, referrer, path) |
| `api_keys` | Auth keys (prefix + bcrypt hash) |
| `redirects` | URL redirects (301/302) |

## API Key Management

```bash
# Create a new key
cd packages/api && pnpm cli key:create admin

# Regenerate an existing key
cd packages/api && pnpm cli key:regenerate admin
```

Keys use prefix-based lookup (first 8 chars) + bcrypt verification. The raw key is shown once at creation; store it securely.

### Scopes (enforced)

Each key carries a `permissions` array of `domain:action` scopes (e.g. `posts:write`, `media:read`, `build:trigger`). Every authenticated REST route and every MCP tool checks the calling key's scopes. The two adapters deny differently: REST returns **403**; MCP **does not register** the tool for that session, so it never appears in `tools/list` and the key sees only the tools it can actually use. Matching rules:

- `*` or `admin` → full access (every scope).
- `<domain>:*` (e.g. `apps:*`) → every action in that domain.
- otherwise an exact `domain:action` match is required.

Available scopes (a `:read` scope only gates the authenticated read routes/tools; public GETs need no key):

| Domain | Scopes | Gates |
|--------|--------|-------|
| `posts` | `posts:read`, `posts:write` | read = MCP list/get (incl. drafts); write = create/update/delete/publish/archive |
| `pages` | `pages:read`, `pages:write` | read = MCP list/get; write = create/update/delete/publish |
| `categories` | `categories:write` | create/update/delete |
| `tags` | `tags:write` | create/update/delete |
| `comments` | `comments:read`, `comments:write` | read = view pending/spam; write = approve/spam/edit/delete/reply |
| `media` | `media:read`, `media:write` | read = list/get; write = upload/delete |
| `apps` | `apps:read`, `apps:write` | read = MCP list; write = create/update/delete/publish/discover/sync |
| `podcasts` | `podcasts:read`, `podcasts:write` | read = MCP list; write = show/episode create/update/delete/publish/upload |
| `redirects` | `redirects:read`, `redirects:write` | read = list; write = create/delete |
| `settings` | `settings:read`, `settings:write` | read = get; write = update |
| `analytics` | `analytics:read` | overview / per-post stats |
| `observability` | `observability:read` | admin observability panel |
| `build` | `build:read`, `build:trigger` | read = status; trigger = start a rebuild |

`key:create <name>` with no scopes mints a **full-admin** (`*`) key; pass explicit scopes for a least-privilege key:

```bash
# full-admin key (default) — for the primary WORDBASE_API_KEY
cd packages/api && pnpm cli key:create admin
# least-privilege key — can only publish posts and trigger builds
cd packages/api && pnpm cli key:create ci posts:write build:trigger
```

Treat a leaked key as a compromise of whatever it is scoped to, and rotate with `key:regenerate`. **Migration note:** existing keys minted before enforcement may carry partial scopes; re-mint or update the deployed `WORDBASE_API_KEY` to `["*"]` (or the scopes its integrations need) so it is not 403d after deploy.

## Design

The frontend uses an "Ink & Paper" editorial aesthetic:

- **Typography** — Cormorant Garamond + Noto Serif SC (headings), system sans-serif (navigation)
- **Color** — Warm paper `#f6f3ee`, deep ink `#1a1a1a`, vermillion accent `#c23a22`
- **Texture** — Subtle SVG noise overlay for paper feel
- **Layout** — Content-focused 680px max width, generous spacing

## License

Private.


### App promo intake and inventory

Put owner-supplied promo originals in `app_promos/` (on this Mac: `/Users/norvyn/Code/Projects/wordbase/app_promos`). They stay unchanged and out of Git. See the [used/unused inventory](docs/design/app-promos-inventory.md) and [preparation/publication workflow](docs/design/app-promos.md). Ordered multi-promo galleries are edited through the existing app API/MCP; adding an asset never publishes a draft app automatically.
