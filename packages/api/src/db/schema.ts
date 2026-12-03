import { sqliteTable, text, integer, real, primaryKey, uniqueIndex, index } from 'drizzle-orm/sqlite-core';

// posts table
export const posts = sqliteTable('posts', {
  id: text('id').primaryKey(),
  slug: text('slug').unique().notNull(),
  title: text('title').notNull(),
  content: text('content').notNull(),
  excerpt: text('excerpt'),
  coverImage: text('cover_image'),
  status: text('status').notNull().default('draft'),
  shareToken: text('share_token').unique(),
  publishedAt: integer('published_at'),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
  meta: text('meta'), // JSON
});

// categories table
export const categories = sqliteTable('categories', {
  id: text('id').primaryKey(),
  slug: text('slug').unique().notNull(),
  name: text('name').notNull(),
  description: text('description'),
  sortOrder: integer('sort_order').default(0),
});

// tags table
export const tags = sqliteTable('tags', {
  id: text('id').primaryKey(),
  slug: text('slug').unique().notNull(),
  name: text('name').notNull(),
});

// post_categories junction table
export const postCategories = sqliteTable('post_categories', {
  postId: text('post_id').notNull(),
  categoryId: text('category_id').notNull(),
}, (t) => ({
  pk: primaryKey({ columns: [t.postId, t.categoryId] }),
}));

// post_tags junction table
export const postTags = sqliteTable('post_tags', {
  postId: text('post_id').notNull(),
  tagId: text('tag_id').notNull(),
}, (t) => ({
  pk: primaryKey({ columns: [t.postId, t.tagId] }),
}));

// comments table
export const comments = sqliteTable('comments', {
  id: text('id').primaryKey(),
  postId: text('post_id').notNull(),
  parentId: text('parent_id'),
  authorName: text('author_name').notNull(),
  authorEmail: text('author_email'),
  authorUrl: text('author_url'),
  content: text('content').notNull(),
  status: text('status').notNull().default('pending'),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  createdAt: integer('created_at').notNull(),
});

// media table
export const media = sqliteTable('media', {
  id: text('id').primaryKey(),
  filename: text('filename').notNull(),
  path: text('path').notNull(),
  mimeType: text('mime_type').notNull(),
  size: integer('size').notNull(),
  width: integer('width'),
  height: integer('height'),
  altText: text('alt_text'),
  createdAt: integer('created_at').notNull(),
});

// pages table
export const pages = sqliteTable('pages', {
  id: text('id').primaryKey(),
  slug: text('slug').unique().notNull(),
  title: text('title').notNull(),
  content: text('content').notNull(),
  sortOrder: integer('sort_order').default(0),
  status: text('status').notNull().default('draft'),
  meta: text('meta'), // JSON
  publishedAt: integer('published_at'),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

// settings table
export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

// page_views table
export const pageViews = sqliteTable('page_views', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  path: text('path').notNull(),
  referrer: text('referrer'),
  userAgent: text('user_agent'),
  ipHash: text('ip_hash'),
  country: text('country'), // ISO-3166-1 alpha-2, geo-looked-up at ingest; null if no GeoIP DB
  visitorId: text('visitor_id'), // client-minted persistent anonymous browser id; null for pre-migration rows
  readingToken: text('reading_token').unique(),
  createdAt: integer('created_at').notNull(),
}, (t) => ({
  // ORM-parity mirror of the indexes created in db/index.ts:initializeDatabase().
  // The raw CREATE INDEX statements there are the load-bearing DDL; these keep the
  // Drizzle schema aware of them. Drives the Observability analytics read path.
  createdIdx: index('ix_page_views_created').on(t.createdAt),
  pathIdx: index('ix_page_views_path').on(t.path),
  countryIdx: index('ix_page_views_country').on(t.country),
}));

export const articleEngagements = sqliteTable('article_engagements', {
  pageViewId: integer('page_view_id').primaryKey().references(() => pageViews.id, { onDelete: 'cascade' }),
  createdAt: integer('created_at').notNull(),
}, (t) => ({
  createdIdx: index('ix_article_engagements_created').on(t.createdAt),
}));

// request_metrics table — one row per server-side request (Stage B observability).
// `route` is the matched Hono pattern (e.g. /api/posts/:id), NOT the raw path,
// so cardinality stays bounded regardless of traffic.
export const requestMetrics = sqliteTable('request_metrics', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  method: text('method').notNull(),
  route: text('route').notNull(),
  status: integer('status').notNull(),
  durationMs: real('duration_ms').notNull(),
  createdAt: integer('created_at').notNull(),
}, (t) => ({
  createdIdx: index('ix_request_metrics_created').on(t.createdAt),
  routeIdx: index('ix_request_metrics_route').on(t.method, t.route),
}));

// api_keys table
export const apiKeys = sqliteTable('api_keys', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  keyPrefix: text('key_prefix').notNull(),
  keyHash: text('key_hash').notNull(),
  permissions: text('permissions').notNull(), // JSON array
  lastUsedAt: integer('last_used_at'),
  createdAt: integer('created_at').notNull(),
});

// redirects table
export const redirects = sqliteTable('redirects', {
  id: text('id').primaryKey(),
  fromPath: text('from_path').unique().notNull(),
  toPath: text('to_path').notNull(),
  statusCode: integer('status_code').default(301),
  createdAt: integer('created_at').notNull(),
});

// podcasts table
export const podcasts = sqliteTable('podcasts', {
  id: text('id').primaryKey(),
  slug: text('slug').unique().notNull(),
  title: text('title').notNull(),
  description: text('description'),
  coverImage: text('cover_image'),
  author: text('author'),
  ownerName: text('owner_name'),
  ownerEmail: text('owner_email'),
  language: text('language').notNull().default('zh-CN'),
  category: text('category'),
  explicit: integer('explicit').notNull().default(0),
  link: text('link'),
  appleUrl: text('apple_url'),
  spotifyUrl: text('spotify_url'),
  copyright: text('copyright'),
  status: text('status').notNull().default('draft'),
  sortOrder: integer('sort_order').default(0),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
  meta: text('meta'),
});

// podcast_episodes table
export const podcastEpisodes = sqliteTable('podcast_episodes', {
  id: text('id').primaryKey(),
  podcastId: text('podcast_id').notNull(),
  slug: text('slug').unique().notNull(),
  guid: text('guid').unique().notNull(),
  title: text('title').notNull(),
  summary: text('summary'),
  showNotes: text('show_notes'),
  transcript: text('transcript'),
  audioUrl: text('audio_url').notNull(),
  audioType: text('audio_type').notNull().default('audio/mpeg'),
  audioSize: integer('audio_size').notNull().default(0),
  duration: integer('duration'),
  coverImage: text('cover_image'),
  episodeNumber: integer('episode_number'),
  seasonNumber: integer('season_number'),
  episodeType: text('episode_type').notNull().default('full'),
  explicit: integer('explicit'),
  status: text('status').notNull().default('draft'),
  publishedAt: integer('published_at'),
  externalSource: text('external_source'),
  externalId: text('external_id'),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
  meta: text('meta'),
}, (t) => ({
  extUnique: uniqueIndex('ux_episode_external').on(t.externalSource, t.externalId),
  podcastIdx: index('ix_episode_podcast').on(t.podcastId),
}));

// episode_feedback table — per-episode listener feedback channel (issue #17).
// reaction ∈ {up, down, null}; category ∈ {repetitive, disagree, boring, shallow, great, other}.
// Append-only history; double-click dedup computed at write time.
export const episodeFeedback = sqliteTable('episode_feedback', {
  id: text('id').primaryKey(),
  episodeId: text('episode_id').notNull(),
  reaction: text('reaction'),
  category: text('category').notNull(),
  note: text('note'),
  listener: text('listener'),
  ipHash: text('ip_hash'),
  createdAt: integer('created_at').notNull(),
}, (t) => ({
  episodeIdx: index('ix_feedback_episode').on(t.episodeId),
  createdIdx: index('ix_feedback_created').on(t.createdAt),
}));

// apps table
export const apps = sqliteTable('apps', {
  id: text('id').primaryKey(),
  slug: text('slug').unique().notNull(),
  name: text('name').notNull(),
  tagline: text('tagline'),
  icon: text('icon'),
  description: text('description'),
  appStoreUrl: text('app_store_url'),
  appStoreId: text('app_store_id'),
  bundleId: text('bundle_id'),
  platform: text('platform').notNull().default('iOS'),
  price: text('price'),
  rating: real('rating'),
  ratingCount: integer('rating_count'),
  accentColor: text('accent_color'),
  features: text('features'),
  screenshots: text('screenshots'),
  links: text('links'),
  status: text('status').notNull().default('draft'),
  sortOrder: integer('sort_order').default(0),
  publishedAt: integer('published_at'),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
  meta: text('meta'),
  // App Store sync columns
  category: text('category'),
  version: text('version'),
  releaseDate: integer('release_date'),
  currentVersionReleaseDate: integer('current_version_release_date'),
  minimumOsVersion: text('minimum_os_version'),
  subtitle: text('subtitle'),
  whatsNew: text('whats_new'),
  featured: integer('featured').notNull().default(0),
  lastSyncedAt: integer('last_synced_at'),
}, (t) => ({
  // Issue #2: prevent concurrent /discover from creating duplicate app rows.
  // SQLite treats NULLs as distinct, so manual apps without an App Store ID are unaffected.
  appStoreIdUnique: uniqueIndex('ux_apps_app_store_id').on(t.appStoreId),
}));

// Reviewed Apple imports are separate from the curated display record.
export const appImports = sqliteTable('app_imports', {
  id: text('id').primaryKey(),
  appId: text('app_id').notNull().references(() => apps.id, { onDelete: 'cascade' }),
  baseHash: text('base_hash').notNull(),
  payload: text('payload').notNull(),
  status: text('status').notNull().default('pending'),
  createdAt: integer('created_at').notNull(),
  reviewedAt: integer('reviewed_at'),
});

// podcast_events table — one row per consumption signal (downloads + RSS feed polls).
// Raw event stream: deduplication is computed at READ time (mirroring page_views),
// so we keep every hit and report raw + deduped counts from the same data.
//   download  → episodeId set; deduped per (ip_hash, episode_id, 30-min window)
//   feed_poll → episodeId null; deduped per (ip_hash, podcast_id, 1-day window)
export const podcastEvents = sqliteTable('podcast_events', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  eventType: text('event_type').notNull(), // 'download' | 'feed_poll'
  podcastId: text('podcast_id').notNull(),
  episodeId: text('episode_id'),
  ipHash: text('ip_hash'),
  userAgent: text('user_agent'),
  referrer: text('referrer'),
  createdAt: integer('created_at').notNull(),
}, (t) => ({
  createdIdx: index('ix_podcast_events_created').on(t.createdAt),
  episodeIdx: index('ix_podcast_events_episode').on(t.eventType, t.episodeId, t.createdAt),
  podcastIdx: index('ix_podcast_events_podcast').on(t.eventType, t.podcastId, t.createdAt),
}));

// share_events table — one row per share-button click (raw event stream,
// aggregated at read time like page_views / podcast_events).
//   target = channel only ('x' | 'wechat' | 'copy' | 'native'); page/episode
//   context lives in `path` (e.g. '/posts/x' or '/podcast#ep-slug').
export const shareEvents = sqliteTable('share_events', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  path: text('path').notNull(),
  target: text('target').notNull(),
  ipHash: text('ip_hash'),
  createdAt: integer('created_at').notNull(),
}, (t) => ({
  createdIdx: index('ix_share_events_created').on(t.createdAt),
  targetIdx: index('ix_share_events_target').on(t.target, t.createdAt),
}));

// i18n_cache table — per-block translated text cache for the bilingual pipeline.
// PK = (source_hash, lang): one row per source block per target language.
// `model` records the provenance of the most recent write ('human' for hand edits
// or a model identifier for AI translations). `human_edited` is a sticky flag:
// once a row is human-edited, AI writes must not overwrite it (enforced in
// services/i18n.service.ts putCache). See Phase 1 plan 2026-06-11.
export const i18nCache = sqliteTable('i18n_cache', {
  sourceHash: text('source_hash').notNull(),
  lang: text('lang').notNull(),
  text: text('text').notNull(),
  model: text('model').notNull(),         // 'human' | 'claude-…'
  humanEdited: integer('human_edited').notNull().default(0),
  updatedAt: integer('updated_at').notNull(),
}, (t) => ({
  pk: primaryKey({ columns: [t.sourceHash, t.lang] }),
}));

// Type exports for queries
export type Post = typeof posts.$inferSelect;
export type NewPost = typeof posts.$inferInsert;
export type Category = typeof categories.$inferSelect;
export type Tag = typeof tags.$inferSelect;
export type Comment = typeof comments.$inferSelect;
export type Media = typeof media.$inferSelect;
export type Page = typeof pages.$inferSelect;
export type Setting = typeof settings.$inferSelect;
export type PageView = typeof pageViews.$inferSelect;
export type RequestMetric = typeof requestMetrics.$inferSelect;
export type ApiKey = typeof apiKeys.$inferSelect;
export type Redirect = typeof redirects.$inferSelect;
export type Podcast = typeof podcasts.$inferSelect;
export type NewPodcast = typeof podcasts.$inferInsert;
export type PodcastEpisode = typeof podcastEpisodes.$inferSelect;
export type NewPodcastEpisode = typeof podcastEpisodes.$inferInsert;
export type App = typeof apps.$inferSelect;
export type EpisodeFeedback = typeof episodeFeedback.$inferSelect;
export type NewEpisodeFeedback = typeof episodeFeedback.$inferInsert;
export type PodcastEvent = typeof podcastEvents.$inferSelect;
export type NewPodcastEvent = typeof podcastEvents.$inferInsert;
export type ShareEvent = typeof shareEvents.$inferSelect;
export type NewShareEvent = typeof shareEvents.$inferInsert;
export type NewApp = typeof apps.$inferInsert;
export type I18nCache = typeof i18nCache.$inferSelect;
export type NewI18nCache = typeof i18nCache.$inferInsert;
