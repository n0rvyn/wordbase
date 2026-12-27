import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import bcrypt from 'bcryptjs';
import { nanoid } from 'nanoid';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.js';
import {
  apiKeys,
  posts,
  postCategories,
  postTags,
  categories,
  tags,
  podcastEpisodes,
} from '../db/schema.js';
import { resetNewTables } from './helpers.js';
import {
  listPosts,
  createPost,
  updatePost,
  getPostWithTerms,
} from '../services/post.service.js';
import { createCategory } from '../services/category.service.js';
import { createTag } from '../services/tag.service.js';
import { createPodcast } from '../services/podcast.service.js';
import {
  createEpisode,
  listEpisodes,
  updateEpisode,
  upsertEpisodeByExternal,
} from '../services/episode.service.js';
import { buildPodcastFeedXml } from '../services/feed.service.js';
import { registerTools } from '../mcp/tools.js';

vi.mock('../services/build.service.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('../services/build.service.js')>();
  return {
    ...original,
    triggerBuild: vi.fn().mockResolvedValue(undefined),
  };
});

const { triggerBuild } = await import('../services/build.service.js');
const triggerBuildSpy = triggerBuild as ReturnType<typeof vi.fn>;
const { app } = await import('../app.js');

type Handler = (args: Record<string, unknown>) => Promise<unknown>;

function buildCapturingServer() {
  const handlers = new Map<string, Handler>();
  return {
    tool(name: string, _desc: string, _schema: unknown, handler: Handler) {
      handlers.set(name, handler);
    },
    getHandler(name: string) {
      return handlers.get(name);
    },
  };
}

let rawKey: string;

beforeAll(async () => {
  rawKey = 'testkey-bugs-30-35';
  const now = Math.floor(Date.now() / 1000);
  await db
    .insert(apiKeys)
    .values({
      id: nanoid(),
      name: 'Bugfix Test Key',
      keyPrefix: rawKey.slice(0, 8),
      keyHash: await bcrypt.hash(rawKey, 10),
      permissions: '["*"]',
      createdAt: now,
    })
    .onConflictDoNothing();
});

beforeEach(async () => {
  await resetNewTables();
  await db.delete(postCategories);
  await db.delete(postTags);
  await db.delete(posts);
  await db.delete(categories);
  await db.delete(tags);
  triggerBuildSpy.mockClear();
});

describe('Issue #30: unknown category or tag slug returns no unrelated posts', () => {
  it('returns empty list and total 0 for unknown category or tag (alone and with status filter)', async () => {
    await createPost({ title: 'Published Post', content: 'body', status: 'published' });

    const byMissingCat = await listPosts({ status: 'published', category: 'no-such-category' });
    expect(byMissingCat.data).toEqual([]);
    expect(byMissingCat.total).toBe(0);

    const byMissingTag = await listPosts({ status: 'published', tag: 'no-such-tag' });
    expect(byMissingTag.data).toEqual([]);
    expect(byMissingTag.total).toBe(0);

    const byMissingTagOnly = await listPosts({ tag: 'still-missing' });
    expect(byMissingTagOnly.data).toEqual([]);
    expect(byMissingTagOnly.total).toBe(0);

    const unfiltered = await listPosts({ status: 'published' });
    expect(unfiltered.total).toBe(1);
    expect(unfiltered.data).toHaveLength(1);
  });
});

describe('Issue #31: atomic post + taxonomy writes in createPost/updatePost', () => {
  it('updatePost rolls back title change and previous tags when tag insert fails with duplicate IDs', async () => {
    const tagA = await createTag({ name: 'TagA' });
    const tagB = await createTag({ name: 'TagB' });
    const post = await createPost({
      title: 'Before',
      content: 'body',
      tagIds: [tagA.id],
    });

    await expect(
      updatePost(post.id, { title: 'After', tagIds: [tagB.id, tagB.id] }),
    ).rejects.toThrow();

    const after = await getPostWithTerms(post.id);
    expect(after?.title).toBe('Before');
    expect(after?.tags.map((t) => t.id)).toEqual([tagA.id]);
  });

  it('createPost rolls back post insert when tag foreign key fails', async () => {
    await expect(
      createPost({
        title: 'Orphan Post',
        content: 'body',
        tagIds: ['nonexistent-tag-id'],
      }),
    ).rejects.toThrow();

    const all = await listPosts();
    expect(all.total).toBe(0);
    expect(all.data).toEqual([]);
  });

  it('updatePost rolls back when category insert fails and succeeds for valid replacement', async () => {
    const catA = await createCategory({ name: 'CatA', slug: 'cat-a' });
    const catB = await createCategory({ name: 'CatB', slug: 'cat-b' });
    const post = await createPost({
      title: 'Original',
      content: 'body',
      categoryIds: [catA.id],
    });

    await expect(
      updatePost(post.id, { title: 'Bad Update', categoryIds: [catB.id, catB.id] }),
    ).rejects.toThrow();

    const unchanged = await getPostWithTerms(post.id);
    expect(unchanged?.title).toBe('Original');
    expect(unchanged?.categories.map((c) => c.id)).toEqual([catA.id]);

    const ok = await updatePost(post.id, { title: 'Good Update', categoryIds: [catB.id] });
    expect(ok?.title).toBe('Good Update');
    const updated = await getPostWithTerms(post.id);
    expect(updated?.categories.map((c) => c.id)).toEqual([catB.id]);
  });
});

describe('Issue #32: upsertEpisodeByExternal must not overwrite another podcast episode', () => {
  it('throws on cross-podcast external conflict without modifying show A, while same-show reimport stays idempotent', async () => {
    const showA = await createPodcast({ title: 'Show A' });
    const showB = await createPodcast({ title: 'Show B' });

    const first = await upsertEpisodeByExternal(showA.id, {
      externalSource: 'rss',
      externalId: 'shared-ext-1',
      guid: 'shared-guid-1',
      title: 'Show A Episode',
      audioUrl: '/uploads/a.mp3',
    });
    expect(first.created).toBe(true);

    await expect(
      upsertEpisodeByExternal(showB.id, {
        externalSource: 'rss',
        externalId: 'shared-ext-1',
        guid: 'shared-guid-1',
        title: 'Show B Attempt',
        audioUrl: '/uploads/b.mp3',
      }),
    ).rejects.toThrow(/another podcast/i);

    const showAEps = await listEpisodes(showA.id);
    expect(showAEps.total).toBe(1);
    expect(showAEps.data[0].title).toBe('Show A Episode');

    const showBEps = await listEpisodes(showB.id);
    expect(showBEps.total).toBe(0);

    // Reimporting into show A remains idempotent.
    const reimport = await upsertEpisodeByExternal(showA.id, {
      externalSource: 'rss',
      externalId: 'shared-ext-1',
      guid: 'shared-guid-1',
      title: 'Show A Updated',
      audioUrl: '/uploads/a.mp3',
    });
    expect(reimport.created).toBe(false);
    expect(reimport.row.podcastId).toBe(showA.id);
    expect(reimport.row.title).toBe('Show A Updated');
  });
});

describe('Issue #33: updateEpisode setting status=published stamps publishedAt', () => {
  it('stamps publishedAt on first publish via status update so RSS includes it, and preserves existing publishedAt', async () => {
    const show = await createPodcast({ title: 'RSS Show' });
    const draft = await createEpisode(show.id, {
      title: 'Draft to Published',
      audioUrl: '/uploads/ep1.mp3',
    });
    expect(draft.publishedAt).toBeNull();

    const pub = await updateEpisode(draft.id, { status: 'published' });
    expect(pub?.status).toBe('published');
    expect(typeof pub?.publishedAt).toBe('number');

    const xml = buildPodcastFeedXml(show, [pub!], 'https://example.com');
    expect((xml.match(/<item>/g) || []).length).toBe(1);

    const originalDate = 1_600_000_000;
    const imported = await createEpisode(show.id, {
      title: 'Imported Draft',
      audioUrl: '/uploads/ep2.mp3',
      publishedAt: originalDate,
    });
    const importedPub = await updateEpisode(imported.id, { status: 'published' });
    expect(importedPub?.publishedAt).toBe(originalDate);
  });
});

describe('Issue #34: drafts never push published episodes out of RSS feed', () => {
  it('feed.xml includes an older published episode even when 205 newer drafts exist', async () => {
    const show = await createPodcast({ title: 'Draft Flood Show' });
    const baseTime = 1_700_000_000;

    const pub = await createEpisode(show.id, {
      title: 'Published Survivor',
      audioUrl: '/uploads/survivor.mp3',
      status: 'published',
      publishedAt: baseTime,
    });
    await db
      .update(podcastEpisodes)
      .set({ createdAt: baseTime - 1000 })
      .where(eq(podcastEpisodes.id, pub.id));

    const draftRows = Array.from({ length: 205 }, (_, i) => ({
      id: `draft-${i}`,
      podcastId: show.id,
      slug: `draft-slug-${i}`,
      guid: `draft-guid-${i}`,
      title: `Draft ${i}`,
      audioUrl: `/uploads/draft-${i}.mp3`,
      audioType: 'audio/mpeg',
      audioSize: 0,
      episodeType: 'full',
      status: 'draft',
      createdAt: baseTime + i + 1,
      updatedAt: baseTime + i + 1,
    }));
    await db.insert(podcastEpisodes).values(draftRows);

    const res = await app.request(`/api/podcasts/${show.slug}/feed.xml`);
    expect(res.status).toBe(200);
    const xml = await res.text();
    expect(xml).toContain('<title>Published Survivor</title>');
    expect((xml.match(/<item>/g) || []).length).toBe(1);
  });

  it('recently published older draft remains eligible when more than 200 published episodes exist', async () => {
    const show = await createPodcast({ title: 'Many Published Show' });
    const baseTime = 1_700_000_000;

    const olderCreated = await createEpisode(show.id, {
      title: 'Old Draft Newly Published',
      audioUrl: '/uploads/old-draft.mp3',
      status: 'published',
      publishedAt: baseTime + 5000,
    });
    await db
      .update(podcastEpisodes)
      .set({ createdAt: baseTime - 5000 })
      .where(eq(podcastEpisodes.id, olderCreated.id));

    const otherPublished = Array.from({ length: 201 }, (_, i) => ({
      id: `pub-${i}`,
      podcastId: show.id,
      slug: `pub-slug-${i}`,
      guid: `pub-guid-${i}`,
      title: `Published ${i}`,
      audioUrl: `/uploads/pub-${i}.mp3`,
      audioType: 'audio/mpeg',
      audioSize: 0,
      episodeType: 'full',
      status: 'published',
      publishedAt: baseTime + i,
      createdAt: baseTime + i,
      updatedAt: baseTime + i,
    }));
    await db.insert(podcastEpisodes).values(otherPublished);

    const res = await app.request(`/api/podcasts/${show.slug}/feed.xml`);
    expect(res.status).toBe(200);
    const xml = await res.text();
    expect(xml).toContain('<title>Old Draft Newly Published</title>');
    expect((xml.match(/<item>/g) || []).length).toBe(200);
  });
});

describe('Issue #35: podcast_update_episode triggers rebuild when unpublishing', () => {
  it('triggers build on published -> draft and skips build on draft -> draft', async () => {
    const server = buildCapturingServer();
    registerTools(server);
    const handler = server.getHandler('podcast_update_episode')!;

    const show = await createPodcast({ title: 'Rebuild Show' });
    const ep = await createEpisode(show.id, {
      title: 'Episode',
      audioUrl: '/uploads/ep.mp3',
      status: 'published',
      publishedAt: 1_700_000_000,
    });
    triggerBuildSpy.mockClear();

    await handler({ id: ep.id, status: 'draft' });
    expect(triggerBuildSpy).toHaveBeenCalledTimes(1);

    triggerBuildSpy.mockClear();
    await handler({ id: ep.id, title: 'Still Draft' });
    expect(triggerBuildSpy).not.toHaveBeenCalled();
  });
});
