import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import bcrypt from 'bcryptjs';
import { nanoid } from 'nanoid';
import { db } from '../db/index.js';
import { createPodcast } from '../services/podcast.service.js';
import { createEpisode, getEpisode, updateEpisode } from '../services/episode.service.js';
import { apiKeys, podcastEpisodes } from '../db/schema.js';
import { resetNewTables } from './helpers.js';

type AnyObj = Record<string, unknown>;

// Mock build.service before importing app
vi.mock('../services/build.service.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('../services/build.service.js')>();
  return {
    ...original,
    triggerBuild: vi.fn().mockResolvedValue(undefined),
  };
});

// Import app AFTER mock is set up
const { app } = await import('../app.js');
const { triggerBuild } = await import('../services/build.service.js');

const triggerBuildSpy = triggerBuild as ReturnType<typeof vi.fn>;

let rawKey: string;

async function seedApiKey() {
  rawKey = 'testkey-abc123';
  const now = Math.floor(Date.now() / 1000);
  await db.insert(apiKeys).values({
    id: nanoid(),
    name: 'Test Key',
    keyPrefix: rawKey.slice(0, 8),
    keyHash: await bcrypt.hash(rawKey, 10),
    permissions: '["*"]',
    createdAt: now,
  }).onConflictDoNothing();
}

function authHeaders() {
  return {
    Authorization: `Bearer ${rawKey}`,
    'content-type': 'application/json',
  };
}

beforeAll(async () => {
  await seedApiKey();
});

afterEach(async () => {
  await resetNewTables();
  triggerBuildSpy.mockClear();
});

describe('POST /api/podcasts', () => {
  it('creates a podcast show and returns 201 with slug', async () => {
    const res = await app.request('/api/podcasts', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ title: '每日综合播客', ownerEmail: 'norvyn@norvyn.com' }),
    });
    expect(res.status).toBe(201);
    const body = await res.json() as AnyObj;
    expect(body.slug).toBeTruthy();
    expect(body.title).toBe('每日综合播客');
  });
});

describe('Episode upsert idempotency over HTTP', () => {
  it('upserts episode twice — total count stays 1', async () => {
    const showRes = await app.request('/api/podcasts', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ title: 'My Show', ownerEmail: 'test@test.com' }),
    });
    const show = await showRes.json() as AnyObj;
    const slug = show.slug as string;

    const epPayload = {
      title: 'Episode 1',
      audioUrl: '/uploads/ep1.mp3',
      audioSize: 1234,
      duration: 600,
      externalSource: 'adam',
      externalId: 'ep-upsert-1',
    };

    // First upsert
    const r1 = await app.request(`/api/podcasts/${slug}/episodes`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(epPayload),
    });
    expect(r1.status).toBe(201);

    // Second upsert (same externalId)
    const r2 = await app.request(`/api/podcasts/${slug}/episodes`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ ...epPayload, title: 'Episode 1 v2' }),
    });
    expect(r2.status).toBe(200);

    // List episodes — should be exactly 1
    const listRes = await app.request(`/api/podcasts/${slug}/episodes`);
    const list = await listRes.json() as AnyObj;
    expect(list.total).toBe(1);
  });
});

describe('GET /api/podcasts/:slug/feed.xml', () => {
  it('returns application/rss+xml content-type', async () => {
    const showRes = await app.request('/api/podcasts', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ title: 'Feed Test Show', ownerEmail: 'rss@test.com' }),
    });
    const show = await showRes.json() as AnyObj;

    const res = await app.request(`/api/podcasts/${show.slug as string}/feed.xml`);
    expect(res.status).toBe(200);
    const ct = res.headers.get('content-type') ?? '';
    expect(ct.toLowerCase()).toContain('application/rss+xml');
  });
});

describe('GET /api/podcasts/episodes/:idOrSlug/transcript.txt', () => {
  async function makeShow() {
    const showRes = await app.request('/api/podcasts', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ title: 'Transcript Show', ownerEmail: 't@test.com' }),
    });
    return (await showRes.json()) as AnyObj;
  }

  it('serves the transcript as text/plain when present', async () => {
    const show = await makeShow();
    const epRes = await app.request(`/api/podcasts/${show.slug as string}/episodes`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ title: 'Has Transcript', audioUrl: '/uploads/t.mp3', transcript: 'hello world transcript' }),
    });
    const ep = (await epRes.json()) as AnyObj;

    const res = await app.request(`/api/podcasts/episodes/${ep.id as string}/transcript.txt`);
    expect(res.status).toBe(200);
    expect((res.headers.get('content-type') ?? '').toLowerCase()).toContain('text/plain');
    expect(await res.text()).toBe('hello world transcript');
  });

  it('404s when the episode has no transcript', async () => {
    const show = await makeShow();
    const epRes = await app.request(`/api/podcasts/${show.slug as string}/episodes`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ title: 'No Transcript', audioUrl: '/uploads/n.mp3' }),
    });
    const ep = (await epRes.json()) as AnyObj;

    const res = await app.request(`/api/podcasts/episodes/${ep.id as string}/transcript.txt`);
    expect(res.status).toBe(404);
  });
});

describe('Apps CRUD', () => {
  it('creates an app with features array and GET returns it', async () => {
    const features = [{ icon: 'star', title: 'Feature A', blurb: 'Nice feature' }];
    const createRes = await app.request('/api/apps', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ name: 'My App', features }),
    });
    expect(createRes.status).toBe(201);
    const created = await createRes.json() as AnyObj;
    expect(created.slug).toBeTruthy();

    const getRes = await app.request(`/api/apps/${created.slug as string}`);
    expect(getRes.status).toBe(200);
    const fetched = await getRes.json() as AnyObj;
    expect(JSON.parse(fetched.features as string)).toEqual(features);
  });
});

describe('Publish triggers triggerBuild (DP-002)', () => {
  it('POST /api/podcasts/:id/publish calls triggerBuild', async () => {
    const showRes = await app.request('/api/podcasts', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ title: 'Publish Test', ownerEmail: 'pub@test.com' }),
    });
    const show = await showRes.json() as AnyObj;

    triggerBuildSpy.mockClear();
    const publishRes = await app.request(`/api/podcasts/${show.id as string}/publish`, {
      method: 'POST',
      headers: authHeaders(),
    });
    expect(publishRes.status).toBe(200);
    expect(triggerBuildSpy).toHaveBeenCalled();
  });

  it('POST /api/podcasts/episodes/:id/publish calls triggerBuild', async () => {
    const showRes = await app.request('/api/podcasts', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ title: 'Ep Publish Test', ownerEmail: 'ep@test.com' }),
    });
    const show = await showRes.json() as AnyObj;

    const epRes = await app.request(`/api/podcasts/${show.slug as string}/episodes`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ title: 'Ep1', audioUrl: '/uploads/e.mp3' }),
    });
    const ep = await epRes.json() as AnyObj;

    triggerBuildSpy.mockClear();
    const publishRes = await app.request(`/api/podcasts/episodes/${ep.id as string}/publish`, {
      method: 'POST',
      headers: authHeaders(),
    });
    expect(publishRes.status).toBe(200);
    expect(triggerBuildSpy).toHaveBeenCalled();
  });

  it('POST /api/apps/:id/publish calls triggerBuild', async () => {
    const createRes = await app.request('/api/apps', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ name: 'App Publish' }),
    });
    const appItem = await createRes.json() as AnyObj;

    triggerBuildSpy.mockClear();
    const publishRes = await app.request(`/api/apps/${appItem.id as string}/publish`, {
      method: 'POST',
      headers: authHeaders(),
    });
    expect(publishRes.status).toBe(200);
    expect(triggerBuildSpy).toHaveBeenCalled();
  });

  it('POST /api/posts/:id/publish calls triggerBuild (DP-002 posts consistency)', async () => {
    const createRes = await app.request('/api/posts', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ title: 'Post for publish test', content: 'Hello world' }),
    });
    const post = await createRes.json() as AnyObj;

    triggerBuildSpy.mockClear();
    const publishRes = await app.request(`/api/posts/${post.id as string}/publish`, {
      method: 'POST',
      headers: authHeaders(),
    });
    expect(publishRes.status).toBe(200);
    expect(triggerBuildSpy).toHaveBeenCalled();
  });
});

describe('Regression: existing routes still work', () => {
  it('GET /api/posts still returns 200', async () => {
    const res = await app.request('/api/posts');
    expect(res.status).toBe(200);
  });
});

describe('public episode changes', () => {
  it('schedules a refresh on publication and withdrawal, but skips draft-only edits', async () => {
    const show = await createPodcast({ title: 'Visibility' });
    const episode = await createEpisode(show.id, { title: 'Example', audioUrl: '/one.mp3' });
    const edit = (status: string) => app.request('/api/podcasts/episodes/' + episode.id, {
      method: 'PUT', headers: authHeaders(), body: JSON.stringify({ status }),
    });
    const feed = async () => (await app.request('/api/podcasts/visibility/feed.xml')).text();
    expect((await edit('published')).status).toBe(200);
    expect(await feed()).toContain('<title>Example</title>');
    expect(triggerBuildSpy).toHaveBeenCalledOnce();
    expect((await edit('draft')).status).toBe(200);
    expect(await feed()).not.toContain('<item>');
    expect((await edit('draft')).status).toBe(200);
    expect(triggerBuildSpy).toHaveBeenCalledTimes(2);
  });

  it('returns a conflict for another show and refreshes on an owning-show withdrawal', async () => {
    await createPodcast({ title: 'First' });
    await createPodcast({ title: 'Second' });
    const upsert = (slug: string, status: string) => app.request('/api/podcasts/' + slug + '/episodes', {
      method: 'POST', headers: authHeaders(), body: JSON.stringify({
        externalSource: 'rss', externalId: '1', audioUrl: '/a.mp3', title: slug, status,
      }),
    });
    const original = await upsert('first', 'published');
    expect(original.status).toBe(201);
    const { id } = await original.json() as { id: string };
    expect((await upsert('second', 'draft')).status).toBe(409);
    expect(await getEpisode(id)).toMatchObject({ title: 'first', status: 'published' });
    expect(triggerBuildSpy).toHaveBeenCalledOnce();
    expect((await upsert('first', 'draft')).status).toBe(200);
    expect((await upsert('first', 'draft')).status).toBe(200);
    expect(triggerBuildSpy).toHaveBeenCalledTimes(2);
  });

  it('selects 200 dated items by publication before limiting, including older drafts just published', async () => {
    const show = await createPodcast({ title: 'Order' });
    const base = { podcastId: show.id, audioUrl: '/a.mp3', updatedAt: 1 };
    await db.insert(podcastEpisodes).values({
      ...base, title: 'Oldest', id: 'old', guid: 'old', slug: 'old', createdAt: 1,
    });
    for (let i = 0; i < 201; i++) {
      const id = 'new-' + i;
      db.insert(podcastEpisodes).values({ ...base, title: id, id, guid: id, slug: id, createdAt: i + 2 }).run();
    }
    const feed = async () => (await app.request('/api/podcasts/order/feed.xml')).text();
    await updateEpisode('old', { status: 'published', publishedAt: 999 });
    expect(await feed()).toContain('<title>Oldest</title>');
    for (let i = 0; i < 201; i++) await updateEpisode('new-' + i, { status: 'published', publishedAt: i });
    const xml = await feed();
    expect(xml.match(/<item>/g)).toHaveLength(200);
    expect(xml.split('<item>')[1]).toContain('<title>Oldest</title>');
    expect(xml).toContain('<title>new-2</title>');
    expect(xml).not.toContain('<title>new-1</title>');
    expect(xml).not.toContain('<title>new-0</title>');
  });
});
