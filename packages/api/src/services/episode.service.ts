import { eq, desc, and, or, inArray, isNotNull, sql } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { db } from '../db/index.js';
import { podcastEpisodes } from '../db/schema.js';
import { uploadMedia, podcastAudioMaxBytes } from './media.service.js';

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9一-鿿]+/g, '-')
    .replace(/^-|-$/g, '');
}

interface ListEpisodesOptions {
  status?: string;
  page?: number;
  limit?: number;
}

type EpisodeRow = typeof podcastEpisodes.$inferSelect;
type EpisodeSummaryRow = Omit<EpisodeRow, 'showNotes' | 'transcript'>;

// Column projection for fields:'summary' — everything except transcript and
// show_notes. Kept as an explicit column list (not "select all minus X") so
// the projection is legible at the call site.
const EPISODE_SUMMARY_COLUMNS = {
  id: podcastEpisodes.id,
  podcastId: podcastEpisodes.podcastId,
  slug: podcastEpisodes.slug,
  guid: podcastEpisodes.guid,
  title: podcastEpisodes.title,
  summary: podcastEpisodes.summary,
  audioUrl: podcastEpisodes.audioUrl,
  audioType: podcastEpisodes.audioType,
  audioSize: podcastEpisodes.audioSize,
  duration: podcastEpisodes.duration,
  coverImage: podcastEpisodes.coverImage,
  episodeNumber: podcastEpisodes.episodeNumber,
  seasonNumber: podcastEpisodes.seasonNumber,
  episodeType: podcastEpisodes.episodeType,
  explicit: podcastEpisodes.explicit,
  status: podcastEpisodes.status,
  publishedAt: podcastEpisodes.publishedAt,
  externalSource: podcastEpisodes.externalSource,
  externalId: podcastEpisodes.externalId,
  createdAt: podcastEpisodes.createdAt,
  updatedAt: podcastEpisodes.updatedAt,
  meta: podcastEpisodes.meta,
};

// Overloaded so the return type tracks the `fields` literal at the call site
// instead of collapsing to a union — see the identical rationale on
// post.service.ts's listPosts. Existing callers (REST routes, service tests)
// pass no `fields` and keep seeing the full row (with transcript/showNotes);
// only MCP's podcast_list_episodes opts into `fields: 'summary'`.
export async function listEpisodes(
  podcastId: string,
  options?: ListEpisodesOptions & { fields?: 'full' },
): Promise<{ data: EpisodeRow[]; total: number; page: number; limit: number }>;
export async function listEpisodes(
  podcastId: string,
  options: ListEpisodesOptions & { fields: 'summary' },
): Promise<{ data: EpisodeSummaryRow[]; total: number; page: number; limit: number }>;
export async function listEpisodes(
  podcastId: string,
  options: ListEpisodesOptions & { fields?: 'full' | 'summary' } = {},
): Promise<{ data: (EpisodeRow | EpisodeSummaryRow)[]; total: number; page: number; limit: number }> {
  const { status, page = 1, limit = 20, fields = 'full' } = options;
  const offset = (page - 1) * limit;

  const conditions = [eq(podcastEpisodes.podcastId, podcastId)];
  if (status) conditions.push(eq(podcastEpisodes.status, status));
  const where = conditions.length === 1 ? conditions[0] : and(...conditions);

  const [countResult] = await db
    .select({ count: sql<number>`count(*)` })
    .from(podcastEpisodes)
    .where(where);
  const total = countResult.count;

  const data =
    fields === 'summary'
      ? await db
          .select(EPISODE_SUMMARY_COLUMNS)
          .from(podcastEpisodes)
          .where(where)
          .orderBy(desc(podcastEpisodes.createdAt))
          .limit(limit)
          .offset(offset)
      : await db
          .select()
          .from(podcastEpisodes)
          .where(where)
          .orderBy(desc(podcastEpisodes.createdAt))
          .limit(limit)
          .offset(offset);

  return { data, total, page, limit };
}

// Apply the RSS eligibility rules and publication order before the item cap.
// The editor's paginated list still sorts by creation time.
export async function listFeedEpisodes(podcastId: string) {
  return db.select().from(podcastEpisodes)
    .where(and(
      eq(podcastEpisodes.podcastId, podcastId),
      eq(podcastEpisodes.status, 'published'),
      isNotNull(podcastEpisodes.publishedAt),
    ))
    .orderBy(desc(podcastEpisodes.publishedAt), desc(podcastEpisodes.createdAt), desc(podcastEpisodes.id))
    .limit(200);
}

export async function getEpisode(idOrSlug: string) {
  const [byId] = await db
    .select()
    .from(podcastEpisodes)
    .where(eq(podcastEpisodes.id, idOrSlug))
    .limit(1);
  if (byId) return byId;

  const [bySlug] = await db
    .select()
    .from(podcastEpisodes)
    .where(eq(podcastEpisodes.slug, idOrSlug))
    .limit(1);
  return bySlug || null;
}

interface CreateEpisodeData {
  title: string;
  audioUrl: string;
  slug?: string;
  guid?: string;
  summary?: string;
  showNotes?: string;
  transcript?: string;
  audioType?: string;
  audioSize?: number;
  duration?: number;
  coverImage?: string;
  episodeNumber?: number;
  seasonNumber?: number;
  episodeType?: string;
  explicit?: number;
  status?: string;
  publishedAt?: number;
  externalSource?: string;
  externalId?: string;
  meta?: string;
}

export async function createEpisode(podcastId: string, data: CreateEpisodeData) {
  if (!data.audioUrl) {
    throw new Error('audioUrl is required');
  }

  const id = nanoid();
  const now = Math.floor(Date.now() / 1000);
  const slug = data.slug || slugify(data.title) || id;
  const guid = data.guid || id;

  const [episode] = await db
    .insert(podcastEpisodes)
    .values({
      id,
      podcastId,
      slug,
      guid,
      title: data.title,
      summary: data.summary ?? null,
      showNotes: data.showNotes ?? null,
      transcript: data.transcript ?? null,
      audioUrl: data.audioUrl,
      audioType: data.audioType || 'audio/mpeg',
      audioSize: Math.floor(data.audioSize ?? 0),
      duration: data.duration !== undefined ? Math.floor(data.duration) : null,
      coverImage: data.coverImage ?? null,
      episodeNumber: data.episodeNumber ?? null,
      seasonNumber: data.seasonNumber ?? null,
      episodeType: data.episodeType || 'full',
      explicit: data.explicit ?? null,
      status: data.status || 'draft',
      publishedAt: data.publishedAt ?? (data.status === 'published' ? now : null),
      externalSource: data.externalSource ?? null,
      externalId: data.externalId ?? null,
      createdAt: now,
      updatedAt: now,
      meta: data.meta ?? null,
    })
    .returning();

  return episode;
}

export async function updateEpisode(id: string, data: Partial<CreateEpisodeData>) {
  return updateEpisodeWithVisibility(id, data).row;
}

// Keep the previous visibility and the write in one SQLite transaction.
// REST and MCP use the flag after commit, without exposing it in the episode.
export function updateEpisodeWithVisibility(id: string, data: Partial<CreateEpisodeData>) {
  const now = Math.floor(Date.now() / 1000);
  const updateValues: Record<string, unknown> = { updatedAt: now };

  if (data.title !== undefined) updateValues.title = data.title;
  if (data.slug !== undefined) updateValues.slug = data.slug;
  if (data.guid !== undefined) updateValues.guid = data.guid;
  if (data.summary !== undefined) updateValues.summary = data.summary;
  if (data.showNotes !== undefined) updateValues.showNotes = data.showNotes;
  if (data.transcript !== undefined) updateValues.transcript = data.transcript;
  if (data.audioUrl !== undefined) updateValues.audioUrl = data.audioUrl;
  if (data.audioType !== undefined) updateValues.audioType = data.audioType;
  if (data.audioSize !== undefined) updateValues.audioSize = Math.floor(data.audioSize);
  if (data.duration !== undefined) updateValues.duration = Math.floor(data.duration);
  if (data.coverImage !== undefined) updateValues.coverImage = data.coverImage;
  if (data.episodeNumber !== undefined) updateValues.episodeNumber = data.episodeNumber;
  if (data.seasonNumber !== undefined) updateValues.seasonNumber = data.seasonNumber;
  if (data.episodeType !== undefined) updateValues.episodeType = data.episodeType;
  if (data.explicit !== undefined) updateValues.explicit = data.explicit;
  if (data.status !== undefined) updateValues.status = data.status;
  if (data.publishedAt != null) {
    updateValues.publishedAt = data.publishedAt;
  } else if (data.status === 'published') {
    updateValues.publishedAt = sql`coalesce(${podcastEpisodes.publishedAt}, ${now})`;
  } else if (data.publishedAt === null) {
    // A REST client can clear a draft date, but must not undate a live item.
    updateValues.publishedAt = data.status === undefined
      ? sql`case when ${podcastEpisodes.status} = 'published' then ${podcastEpisodes.publishedAt} else null end`
      : null;
  }
  if (data.externalSource !== undefined) updateValues.externalSource = data.externalSource;
  if (data.externalId !== undefined) updateValues.externalId = data.externalId;
  if (data.meta !== undefined) updateValues.meta = data.meta;

  return db.transaction((tx) => {
    const where = eq(podcastEpisodes.id, id);
    const before = tx.select({ status: podcastEpisodes.status }).from(podcastEpisodes).where(where).get();
    const row = tx.update(podcastEpisodes).set(updateValues).where(where).returning().get() ?? null;
    return { row, affectsSite: !!row && (before?.status === 'published' || row.status === 'published') };
  });
}

export async function deleteEpisode(id: string) {
  const [deleted] = await db
    .delete(podcastEpisodes)
    .where(eq(podcastEpisodes.id, id))
    .returning();
  return deleted || null;
}

export async function publishEpisode(id: string) {
  return updateEpisode(id, { status: 'published' });
}

export class EpisodeConflictError extends Error {
  constructor() {
    super('This external episode already belongs to another podcast.');
  }
}

// The database makes both GUID and (source, external ID) globally unique.
// Reject a conflicting feed before creating a show or applying any of its edits.
export function checkFeedOwnership(podcastId: string | undefined, source: string, guids: string[]) {
  for (let i = 0; i < guids.length; i += 400) {
    const batch = guids.slice(i, i + 400);
    const matches = db.select({ podcastId: podcastEpisodes.podcastId }).from(podcastEpisodes)
      .where(or(
        inArray(podcastEpisodes.guid, batch),
        and(eq(podcastEpisodes.externalSource, source), inArray(podcastEpisodes.externalId, batch)),
      )).all();
    if (matches.some(row => row.podcastId !== podcastId)) throw new EpisodeConflictError();
  }
}

interface UpsertEpisodeByExternalData extends CreateEpisodeData {
  externalSource: string;
  externalId: string;
}

export async function upsertEpisodeByExternal(
  podcastId: string,
  data: UpsertEpisodeByExternalData
) {
  if (!data.externalSource || !data.externalId) {
    throw new Error('externalSource and externalId are required');
  }

  const [existing] = await db
    .select()
    .from(podcastEpisodes)
    .where(
      and(
        eq(podcastEpisodes.externalSource, data.externalSource),
        eq(podcastEpisodes.externalId, data.externalId)
      )
    )
    .limit(1);

  if (existing) {
    if (existing.podcastId !== podcastId) throw new EpisodeConflictError();
    const { row, affectsSite } = updateEpisodeWithVisibility(existing.id, data);
    if (!row) throw new Error('Episode no longer exists');
    return { row, created: false, affectsSite };
  } else {
    const created = await createEpisode(podcastId, data);
    return { row: created, created: true, affectsSite: created.status === 'published' };
  }
}

interface UploadEpisodeAudioData {
  filename: string;
  base64: string;
  mimeType: string;
}

export async function uploadEpisodeAudio(data: UploadEpisodeAudioData) {
  const buffer = Buffer.from(data.base64, 'base64');
  const file = {
    name: data.filename,
    size: buffer.length,
    type: data.mimeType,
    arrayBuffer: async () => buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer,
  };

  const record = await uploadMedia({ file, maxSize: podcastAudioMaxBytes() });
  return { url: record.url, size: record.size, mimeType: record.mimeType };
}
