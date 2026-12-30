import { describe, it, expect, beforeEach } from 'vitest';
import { resetNewTables } from './helpers.js';
import { createPodcast } from '../services/podcast.service.js';
import {
  checkFeedOwnership,
  createEpisode,
  listEpisodes,
  getEpisode,
  upsertEpisodeByExternal,
  publishEpisode,
  updateEpisode,
  deleteEpisode,
} from '../services/episode.service.js';

beforeEach(resetNewTables);

describe('episode service', () => {
  it('createEpisode without audioUrl throws', async () => {
    const show = await createPodcast({ title: 'Test Show' });
    await expect(
      createEpisode(show.id, { title: 'Episode 1', audioUrl: '' })
    ).rejects.toThrow();
  });

  it('createEpisode with audioUrl returns row with defaults', async () => {
    const show = await createPodcast({ title: 'Test Show 2' });
    const ep = await createEpisode(show.id, {
      title: 'First Episode',
      audioUrl: '/uploads/ep1.mp3',
    });
    expect(ep.id).toBeTruthy();
    expect(ep.guid).toBeTruthy();
    expect(ep.audioType).toBe('audio/mpeg');
    expect(ep.episodeType).toBe('full');
    expect(ep.status).toBe('draft');
    expect(ep.slug).toBeTruthy();
  });

  it('upsertEpisodeByExternal with same externalId yields one row with latest title', async () => {
    const show = await createPodcast({ title: 'Test Show 3' });
    const r1 = await upsertEpisodeByExternal(show.id, {
      externalSource: 'adam',
      externalId: 'ep-abc',
      title: 'Original Title',
      audioUrl: '/uploads/ep.mp3',
    });
    expect(r1.created).toBe(true);

    const r2 = await upsertEpisodeByExternal(show.id, {
      externalSource: 'adam',
      externalId: 'ep-abc',
      title: 'Updated Title',
      audioUrl: '/uploads/ep.mp3',
    });
    expect(r2.created).toBe(false);

    const list = await listEpisodes(show.id);
    expect(list.data.length).toBe(1);
    expect(list.data[0].title).toBe('Updated Title');
  });

  it('upsertEpisodeByExternal with empty externalId throws', async () => {
    const show = await createPodcast({ title: 'Test Show 4' });
    await expect(
      upsertEpisodeByExternal(show.id, {
        externalSource: 'adam',
        externalId: '',
        title: 'Bad Episode',
        audioUrl: '/uploads/ep.mp3',
      })
    ).rejects.toThrow();
  });

  it('publishEpisode sets status=published and numeric publishedAt', async () => {
    const show = await createPodcast({ title: 'Test Show 5' });
    const ep = await createEpisode(show.id, {
      title: 'To Publish Ep',
      audioUrl: '/uploads/ep.mp3',
    });
    const published = await publishEpisode(ep.id);
    expect(published?.status).toBe('published');
    expect(typeof published?.publishedAt).toBe('number');
  });

  it('publishEpisode preserves an already-set publishedAt (imported original date)', async () => {
    const show = await createPodcast({ title: 'Test Show 5b' });
    const original = 1_600_000_000; // a fixed historical epoch
    const ep = await createEpisode(show.id, {
      title: 'Imported Ep',
      audioUrl: '/uploads/ep.mp3',
      publishedAt: original,
    });
    expect(ep.publishedAt).toBe(original);
    const published = await publishEpisode(ep.id);
    expect(published?.status).toBe('published');
    expect(published?.publishedAt).toBe(original); // not overwritten with now()
  });

  it('getEpisode finds by id and by slug', async () => {
    const show = await createPodcast({ title: 'Test Show 6' });
    const ep = await createEpisode(show.id, {
      title: 'Find Me Episode',
      audioUrl: '/uploads/ep.mp3',
    });
    const byId = await getEpisode(ep.id);
    expect(byId?.id).toBe(ep.id);

    const bySlug = await getEpisode(ep.slug);
    expect(bySlug?.id).toBe(ep.id);
  });

  it('deleteEpisode removes the row', async () => {
    const show = await createPodcast({ title: 'Test Show 7' });
    const ep = await createEpisode(show.id, {
      title: 'Delete Me Episode',
      audioUrl: '/uploads/ep.mp3',
    });
    await deleteEpisode(ep.id);
    const found = await getEpisode(ep.id);
    expect(found).toBeNull();
  });

  it('createEpisode persists coverImage / transcript / audioType / episodeType / explicit / publishedAt round-trip', async () => {
    const show = await createPodcast({ title: 'Test Show 8' });
    const fixedPublishedAt = 1_780_000_000;
    const ep = await createEpisode(show.id, {
      title: 'Round-trip Episode',
      audioUrl: '/uploads/ep.wav',
      audioType: 'audio/wav',
      coverImage: 'https://x/c.jpg',
      transcript: 'T',
      episodeType: 'bonus',
      explicit: 1,
      publishedAt: fixedPublishedAt,
    });
    expect(ep.coverImage).toBe('https://x/c.jpg');
    expect(ep.transcript).toBe('T');
    expect(ep.audioType).toBe('audio/wav');
    expect(ep.audioType).not.toBe('audio/mpeg'); // not the default
    expect(ep.episodeType).toBe('bonus');
    expect(ep.explicit).toBe(1);
    expect(ep.publishedAt).toBe(fixedPublishedAt);

    // Read-back round-trip via getEpisode (different code path from create).
    const refetched = await getEpisode(ep.id);
    expect(refetched?.coverImage).toBe('https://x/c.jpg');
    expect(refetched?.transcript).toBe('T');
    expect(refetched?.audioType).toBe('audio/wav');
    expect(refetched?.episodeType).toBe('bonus');
    expect(refetched?.explicit).toBe(1);
    expect(refetched?.publishedAt).toBe(fixedPublishedAt);
  });

  it('updateEpisode persists duration', async () => {
    const show = await createPodcast({ title: 'Test Show 9' });
    const ep = await createEpisode(show.id, {
      title: 'Duration Episode',
      audioUrl: '/uploads/ep.mp3',
    });
    const updated = await updateEpisode(ep.id, { duration: 743 });
    expect(updated?.duration).toBe(743);
  });
});

describe('publication and import invariants', () => {
  it('dates the first published write and preserves explicit and existing dates', async () => {
    const show = await createPodcast({ title: 'Dates' });
    const body = { title: 'First', audioUrl: '/one.mp3' };
    const first = await createEpisode(show.id, body);
    expect(first.publishedAt).toBeNull();
    const live = await updateEpisode(first.id, { status: 'published' });
    expect(live?.publishedAt).toEqual(expect.any(Number));
    await updateEpisode(first.id, { status: 'draft' });
    expect((await updateEpisode(first.id, { status: 'published' }))?.publishedAt).toBe(live?.publishedAt);
    const original = await createEpisode(show.id, { ...body, title: 'Original', publishedAt: 123 });
    expect((await updateEpisode(original.id, { status: 'published' }))?.publishedAt).toBe(123);
    expect((await updateEpisode(original.id, { status: 'published', publishedAt: 0 }))?.publishedAt).toBe(0);
    const direct = await createEpisode(show.id, { ...body, title: 'Live', status: 'published' });
    expect(direct.publishedAt).toEqual(expect.any(Number));
  });

  it('protects the owner of both the feed GUID and the external key', async () => {
    const a = await createPodcast({ title: 'Owner' });
    const b = await createPodcast({ title: 'Other' });
    const data = { externalSource: 'rss', externalId: 'ext', guid: 'g', title: 'One', audioUrl: '/one.mp3' };
    const { row } = await upsertEpisodeByExternal(a.id, data);
    await expect(upsertEpisodeByExternal(b.id, { ...data, title: 'Bad' })).rejects.toThrow(/another podcast/);
    expect(() => checkFeedOwnership(b.id, 'rss', ['unrelated', 'ext'])).toThrow(/another podcast/);
    expect(() => checkFeedOwnership(undefined, 'other', ['g'])).toThrow(/another podcast/);
    expect(() => checkFeedOwnership(a.id, 'rss', ['g'])).not.toThrow();
    expect(await getEpisode(row.id)).toEqual(row);
    expect((await listEpisodes(b.id)).total).toBe(0);
    const retry = await upsertEpisodeByExternal(a.id, { ...data, title: 'Edited' });
    expect(retry).toMatchObject({ created: false, row: { id: row.id, title: 'Edited' } });
  });
});
