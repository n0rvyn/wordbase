import { describe, it, expect, vi, beforeEach } from 'vitest';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { registerTools } from '../mcp/tools.js';

// ── Existing harness (names only, handlers discarded) ──────────────────────
function buildFakeServer() {
  const names: string[] = [];
  const server = {
    tool(name: string, _desc: string, _schema: unknown, _handler: unknown) {
      names.push(name);
    },
    getNames() {
      return names;
    },
  };
  return server;
}

// ── New harness (captures name → handler for behavior tests) ───────────────
type Handler = (args: Record<string, unknown>) => Promise<unknown>;

function buildCapturingServer() {
  const handlers = new Map<string, Handler>();
  const names: string[] = [];
  return {
    tool(name: string, _desc: string, _schema: unknown, handler: Handler) {
      names.push(name);
      handlers.set(name, handler);
    },
    getHandler(name: string) {
      return handlers.get(name);
    },
    getNames() {
      return names;
    },
  };
}

// ── Mock services ──────────────────────────────────────────────────────────
vi.mock('../services/app.service.js', () => ({
  listApps: vi.fn(async () => ({ data: [], total: 0, page: 1, limit: 20 })),
  getApp: vi.fn(async () => null),
  createApp: vi.fn(async (data: Record<string, unknown>) => ({ id: 'app1', ...data })),
  updateApp: vi.fn(async (_id: string, data: Record<string, unknown>) => ({ id: _id, ...data })),
  deleteApp: vi.fn(async () => null),
  publishApp: vi.fn(async () => null),
  discoverApps: vi.fn(async () => ({ created: [], existing: [] })),
}));

vi.mock('../services/page.service.js', () => ({
  listPages: vi.fn(async () => []),
  getPage: vi.fn(async () => null),
  createPage: vi.fn(async (data: Record<string, unknown>) => ({ id: 'page1', ...data })),
  updatePage: vi.fn(async () => null),
  deletePage: vi.fn(async () => null),
  publishPage: vi.fn(async () => null),
}));

vi.mock('../services/post.service.js', () => ({
  listPosts: vi.fn(async () => ({ data: [], total: 0 })),
  getPost: vi.fn(async () => null),
  createPost: vi.fn(async (data: Record<string, unknown>) => ({ id: 'post1', ...data })),
  updatePost: vi.fn(async () => null),
}));

vi.mock('../services/media.service.js', () => ({
  listMedia: vi.fn(async () => ({ data: [], total: 0 })),
  uploadMedia: vi.fn(async () => ({ id: 'media1' })),
  deleteMedia: vi.fn(async () => null),
}));

vi.mock('../services/comment.service.js', () => ({
  listComments: vi.fn(async () => ({ data: [], total: 0 })),
  updateCommentStatus: vi.fn(async () => null),
  createComment: vi.fn(async () => ({ id: 'comment1' })),
  deleteComment: vi.fn(async () => null),
}));

vi.mock('../services/analytics.service.js', () => ({
  getOverview: vi.fn(async () => ({})),
  getTopPosts: vi.fn(async () => []),
  getTrends: vi.fn(async () => []),
  getContentStats: vi.fn(async () => ({})),
}));

vi.mock('../services/build.service.js', () => ({
  triggerBuild: vi.fn(async () => ({ status: 'ok' })),
  getBuildStatus: vi.fn(() => ({ status: 'idle' })),
}));

vi.mock('../services/redirect.service.js', () => ({
  listRedirects: vi.fn(async () => []),
  createRedirect: vi.fn(async (data: Record<string, unknown>) => ({ id: 'r1', ...data })),
  deleteRedirect: vi.fn(async () => null),
}));

vi.mock('../services/podcast.service.js', () => ({
  listPodcasts: vi.fn(async () => ({ data: [], total: 0 })),
  getPodcast: vi.fn(async () => null),
  createPodcast: vi.fn(async (data: Record<string, unknown>) => ({ id: 'pod1', ...data })),
  updatePodcast: vi.fn(async () => null),
  publishPodcast: vi.fn(async () => null),
}));

vi.mock('../services/episode.service.js', () => ({
  listEpisodes: vi.fn(async () => ({ data: [], total: 0 })),
  createEpisode: vi.fn(async (data: Record<string, unknown>) => ({ id: 'ep1', ...data })),
  updateEpisodeWithVisibility: vi.fn(() => ({ row: null, affectsSite: false })),
  checkFeedOwnership: vi.fn(),
  upsertEpisodeByExternal: vi.fn(async (data: Record<string, unknown>) => ({ id: 'ep1', ...data })),
  publishEpisode: vi.fn(async () => null),
  uploadEpisodeAudio: vi.fn(async () => ({ url: 'http://example.com/audio.mp3' })),
}));

vi.mock('../services/podcast-analytics.service.js', () => ({
  getPodcastSummary: vi.fn(async () => ({ days: 30, totalDownloads: 5, windowDownloads: 3, subscriberEstimate: 2, subscriberWindowDays: 7 })),
  getTopEpisodes: vi.fn(async () => [{ episodeId: 'ep1', title: 'E1', slug: 'e1', downloads: 5 }]),
  getPodcastClients: vi.fn(async () => [{ type: 'Overcast', count: 2 }]),
}));

vi.mock('../services/feedback.service.js', () => ({
  listFeedbackSince: vi.fn(async () => []),
  createFeedback: vi.fn(async () => ({ id: 'fb1' })),
  listFeedbackByEpisode: vi.fn(async () => ({ data: [], page: 1, limit: 50 })),
}));

vi.mock('../services/feed-import.service.js', () => ({
  parseExternalFeed: vi.fn(() => ({
    show: { title: 'Feed Show', coverImage: 'http://cdn/feed.jpg', ownerEmail: 'feed@x.com' },
    episodes: [{ guid: 'g1', title: 'E1', audioUrl: 'http://cdn/a.mp3' }],
  })),
}));

vi.mock('../lib/safe-fetch.js', () => ({
  safeFetch: vi.fn(async () => ({
    ok: true,
    status: 200,
    statusText: 'OK',
    text: async () => '<rss/>',
    arrayBuffer: async () => new ArrayBuffer(0),
  })),
}));

vi.mock('../services/app-sync.service.js', () => ({
  syncApp: vi.fn(async () => ({ appId: 'app1', slug: 'app-1', status: 'draft', fields: [] })),
  syncAllApps: vi.fn(async () => ({ synced: 0, failed: [], changes: [] })),
}));

// ── Tests ──────────────────────────────────────────────────────────────────

describe('registerTools — tool name registration', () => {
  it('registers all existing post_* / media_* / build_* tools', () => {
    const server = buildFakeServer();
    registerTools(server);
    const names = server.getNames();
    expect(names).toContain('post_create');
    expect(names).toContain('media_upload');
    expect(names).toContain('post_list');
    expect(names).toContain('post_get');
    expect(names).toContain('media_list');
    expect(names).toContain('build_trigger');
  });

  it('registers new podcast_* tools', () => {
    const server = buildFakeServer();
    registerTools(server);
    const names = server.getNames();
    expect(names).toContain('podcast_list_shows');
    expect(names).toContain('podcast_create_show');
    expect(names).toContain('podcast_publish_show');
    expect(names).toContain('podcast_list_episodes');
    expect(names).toContain('podcast_create_episode');
    expect(names).toContain('podcast_upload_audio_from_url');
    expect(names).toContain('podcast_publish_episode');
    expect(names).toContain('podcast_analytics');
  });

  it('registers new app_* tools', () => {
    const server = buildFakeServer();
    registerTools(server);
    const names = server.getNames();
    expect(names).toContain('app_list');
    expect(names).toContain('app_create');
    expect(names).toContain('app_publish');
  });

  it('registers 8 new Phase 8 tools', () => {
    const server = buildFakeServer();
    registerTools(server);
    const names = server.getNames();
    expect(names).toContain('page_list');
    expect(names).toContain('page_get');
    expect(names).toContain('page_create');
    expect(names).toContain('page_update');
    expect(names).toContain('page_delete');
    expect(names).toContain('page_publish');
    expect(names).toContain('app_update');
    expect(names).toContain('app_discover');
  });
});

// Exercises the REAL SDK serialization path (the one the mocked harness above
// never touches). The plain { type, description } input schemas used to be
// misread by the SDK as `annotations`, which made tools/list emit an
// `annotations.title` object and crash the client on the 5 title-bearing tools.
// This block connects a real Client to a real McpServer over an in-memory
// transport and asserts on the actual tools/list response.
describe('registerTools — real tools/list serialization', () => {
  async function listToolsViaRealSdk() {
    const mcp = new McpServer({ name: 'wordbase-test', version: '0.0.0' });
    registerTools(mcp);

    const client = new Client({ name: 'test-client', version: '0.0.0' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await Promise.all([mcp.connect(serverTransport), client.connect(clientTransport)]);

    const { tools } = await client.listTools();
    await client.close();
    return tools;
  }

  // The 5 tools whose input schema carries a `title` field — the exact ones that
  // previously produced the `annotations.title` invalid_type crash.
  const TITLE_TOOLS = [
    'post_create',
    'podcast_create_show',
    'podcast_create_episode',
    'page_create',
    'page_update',
  ];

  it('tools/list succeeds and no tool emits an object-valued annotations.title', async () => {
    const tools = await listToolsViaRealSdk();
    expect(tools.length).toBeGreaterThan(30);
    for (const t of tools) {
      const title = t.annotations?.title;
      // annotations.title, if present, must be a string — never the schema object.
      expect(typeof title === 'undefined' || typeof title === 'string').toBe(true);
    }
  });

  it('title-bearing tools advertise `title` as an input parameter, not an annotation', async () => {
    const tools = await listToolsViaRealSdk();
    for (const name of TITLE_TOOLS) {
      const tool = tools.find((t) => t.name === name);
      expect(tool, `tool ${name} should be listed`).toBeDefined();
      expect(tool!.inputSchema.properties).toHaveProperty('title');
      expect(tool!.annotations?.title).toBeUndefined();
    }
  });

  it('input schema descriptions survive into the emitted JSON', async () => {
    const tools = await listToolsViaRealSdk();
    const createPost = tools.find((t) => t.name === 'post_create')!;
    const props = createPost.inputSchema.properties as Record<string, { description?: string }>;
    expect(props.title.description).toBe(
      "Post title. 用户说『写一篇关于 XX 的文章』时,XX 通常就是这个字段的值. Example: title: 'RSS 是什么'."
    );
    expect(props.content.description).toBe(
      "Post content in Markdown. 把用户口述/给定的正文直接转成 Markdown 传入. Example: content: '# 引言\\n\\n正文……'."
    );
  });
});

describe('registerTools — handler behavior (Phase 8)', () => {
  let server: ReturnType<typeof buildCapturingServer>;

  beforeEach(async () => {
    vi.clearAllMocks();
    server = buildCapturingServer();
    registerTools(server);
  });

  it('app_update allows curated copy and artwork while excluding identity and ratings from this adapter', async () => {
    const { updateApp } = await import('../services/app.service.js');
    const handler = server.getHandler('app_update')!;
    await handler({
      id: 'app1',
      name: 'My App',
      tagline: 'Cool tagline',
      // Curated fields pass through; identity and rating are excluded here:
      description: 'Handwritten copy',
      screenshots: '["url1"]',
      icon: 'http://icon.png',
      appStoreId: '12345',
      rating: 4.5,
    });

    expect(updateApp).toHaveBeenCalledOnce();
    const callArgs = (updateApp as ReturnType<typeof vi.fn>).mock.calls[0];
    const passedData = callArgs[1] as Record<string, unknown>;

    // sync-safe fields pass through
    expect(passedData.name).toBe('My App');
    expect(passedData.tagline).toBe('Cool tagline');

    // Public artwork and copy are manually editable
    expect(passedData.description).toBe('Handwritten copy');
    expect(passedData.screenshots).toBe('["url1"]');
    expect(passedData.icon).toBe('http://icon.png');
    expect(passedData).not.toHaveProperty('appStoreId');
    expect(passedData).not.toHaveProperty('rating');
  });

  it('page_create with app arg stamps meta.appId', async () => {
    const { createPage } = await import('../services/page.service.js');
    const handler = server.getHandler('page_create')!;
    await handler({
      title: 'Delphi Privacy Policy',
      content: '# Privacy',
      slug: 'delphi-privacy',
      app: 'delphi',
    });

    expect(createPage).toHaveBeenCalledOnce();
    const callArgs = (createPage as ReturnType<typeof vi.fn>).mock.calls[0];
    const passedData = callArgs[0] as Record<string, unknown>;
    const meta = JSON.parse(passedData.meta as string);
    expect(meta.appId).toBe('delphi');
  });

  it('page_create with app arg + malformed meta returns isError (no throw, no createPage)', async () => {
    const { createPage } = await import('../services/page.service.js');
    (createPage as ReturnType<typeof vi.fn>).mockClear();
    const handler = server.getHandler('page_create')!;
    const result = await handler({
      title: 'Bad Meta Page',
      content: '# x',
      app: 'delphi',
      meta: '{not valid json',
    }) as { isError?: boolean };

    expect(result.isError).toBe(true);
    expect(createPage).not.toHaveBeenCalled();
  });

  it('podcast_analytics aggregates summary + top episodes + clients into one JSON payload', async () => {
    const { getPodcastSummary, getTopEpisodes, getPodcastClients } = await import('../services/podcast-analytics.service.js');
    const handler = server.getHandler('podcast_analytics')!;
    const result = await handler({ days: 30, limit: 10 }) as { content: { text: string }[] };

    expect(getPodcastSummary).toHaveBeenCalledWith(30);
    expect(getTopEpisodes).toHaveBeenCalledWith(10);
    expect(getPodcastClients).toHaveBeenCalledWith(10);

    const payload = JSON.parse(result.content[0].text);
    expect(payload.summary.totalDownloads).toBe(5);
    expect(payload.topEpisodes[0].episodeId).toBe('ep1');
    expect(payload.clients[0].type).toBe('Overcast');
  });

  it('page_publish calls publishPage (not updatePage) and returns isError on null', async () => {
    const { publishPage, updatePage } = await import('../services/page.service.js');
    const handler = server.getHandler('page_publish')!;
    // publishPage mock returns null by default
    const result = await handler({ id: 'nonexistent' }) as { isError?: boolean };

    expect(publishPage).toHaveBeenCalledOnce();
    expect(updatePage).not.toHaveBeenCalled();
    expect(result.isError).toBe(true);
  });

  it('page_publish triggers a rebuild when the page exists', async () => {
    const { publishPage } = await import('../services/page.service.js');
    const { triggerBuild } = await import('../services/build.service.js');
    (publishPage as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ id: 'page1', status: 'published' });
    const handler = server.getHandler('page_publish')!;
    await handler({ id: 'page1' });
    expect(triggerBuild).toHaveBeenCalledOnce();
  });

  it('page_create published triggers a rebuild; draft does not', async () => {
    const { triggerBuild } = await import('../services/build.service.js');
    const handler = server.getHandler('page_create')!;
    // createPage mock echoes the input data, so status flows through.
    await handler({ title: 'P', content: 'x', status: 'published' });
    expect(triggerBuild).toHaveBeenCalledOnce();

    (triggerBuild as ReturnType<typeof vi.fn>).mockClear();
    await handler({ title: 'P2', content: 'x' });
    expect(triggerBuild).not.toHaveBeenCalled();
  });

  it('page_update to published triggers a rebuild', async () => {
    const { updatePage } = await import('../services/page.service.js');
    const { triggerBuild } = await import('../services/build.service.js');
    (updatePage as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ id: 'page1', status: 'published' });
    const handler = server.getHandler('page_update')!;
    await handler({ id: 'page1', status: 'published' });
    expect(triggerBuild).toHaveBeenCalledOnce();
  });

  it('page_update unpublish (published→draft) triggers a rebuild so the site drops it', async () => {
    const { getPage, updatePage } = await import('../services/page.service.js');
    const { triggerBuild } = await import('../services/build.service.js');
    (getPage as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ id: 'page1', status: 'published' });
    (updatePage as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ id: 'page1', status: 'draft' });
    const handler = server.getHandler('page_update')!;
    await handler({ id: 'page1', status: 'draft' });
    expect(triggerBuild).toHaveBeenCalledOnce();
  });

  it('page_update draft content edit (was draft) does NOT rebuild', async () => {
    const { getPage, updatePage } = await import('../services/page.service.js');
    const { triggerBuild } = await import('../services/build.service.js');
    (getPage as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ id: 'page1', status: 'draft' });
    (updatePage as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ id: 'page1', status: 'draft' });
    const handler = server.getHandler('page_update')!;
    await handler({ id: 'page1', content: 'edited' });
    expect(triggerBuild).not.toHaveBeenCalled();
  });

  it('page_delete of a published page triggers a rebuild; a draft does not', async () => {
    const { deletePage } = await import('../services/page.service.js');
    const { triggerBuild } = await import('../services/build.service.js');
    (deletePage as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ id: 'page1', status: 'published' });
    const handler = server.getHandler('page_delete')!;
    await handler({ id: 'page1' });
    expect(triggerBuild).toHaveBeenCalledOnce();

    (triggerBuild as ReturnType<typeof vi.fn>).mockClear();
    (deletePage as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ id: 'page2', status: 'draft' });
    await handler({ id: 'page2' });
    expect(triggerBuild).not.toHaveBeenCalled();
  });

  it('podcast_get_feedback is registered and reachable (full-admin scope)', async () => {
    const server = buildCapturingServer();
    registerTools(server, ['*']);
    expect(server.getNames()).toContain('podcast_get_feedback');
    const handler = server.getHandler('podcast_get_feedback')!;
    const result = await handler({}) as { isError?: boolean; content: { text: string }[] };
    expect(result.isError).toBeFalsy();
    // default returns an empty array (mock) → JSON-stringified
    expect(JSON.parse(result.content[0].text)).toEqual([]);
  });

  // Task 3: scope enforcement moved from "registered but isError at call time"
  // to "not registered at all" — a posts-only key never sees podcast_get_feedback
  // in the tool set, rather than seeing it and getting a denial when called.
  it('podcast_get_feedback is scope-gated to podcasts:read (not registered for a posts-only key)', async () => {
    const server = buildCapturingServer();
    registerTools(server, ['posts:write']); // no podcasts:read
    expect(server.getNames()).not.toContain('podcast_get_feedback');

    // positive control: a full-admin key still gets it registered.
    const fullServer = buildCapturingServer();
    registerTools(fullServer, ['*']);
    expect(fullServer.getNames()).toContain('podcast_get_feedback');
  });
});

// The REST publish routes (routes/podcasts.ts, routes/apps.ts) call triggerBuild()
// so the static site rebuilds. The MCP publish handlers used to skip it, so an
// MCP-driven publish left the site stale. These assert parity.
describe('registerTools — MCP publish triggers a rebuild (parity with REST)', () => {
  let server: ReturnType<typeof buildCapturingServer>;

  beforeEach(() => {
    vi.clearAllMocks();
    server = buildCapturingServer();
    registerTools(server);
  });

  it('podcast_publish_show triggers build on success, but not on not-found', async () => {
    const { triggerBuild } = await import('../services/build.service.js');
    const { publishPodcast } = await import('../services/podcast.service.js');

    // not-found → no rebuild
    (publishPodcast as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null);
    await server.getHandler('podcast_publish_show')!({ id: 'missing' });
    expect(triggerBuild).not.toHaveBeenCalled();

    // success → rebuild fires
    (publishPodcast as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ id: 'p1', status: 'published' });
    await server.getHandler('podcast_publish_show')!({ id: 'p1' });
    expect(triggerBuild).toHaveBeenCalledOnce();
  });

  it('podcast_publish_episode triggers build on success', async () => {
    const { triggerBuild } = await import('../services/build.service.js');
    const { publishEpisode } = await import('../services/episode.service.js');
    (publishEpisode as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ id: 'e1', status: 'published' });
    await server.getHandler('podcast_publish_episode')!({ id: 'e1' });
    expect(triggerBuild).toHaveBeenCalledOnce();
  });

  it('app_publish triggers build on success', async () => {
    const { triggerBuild } = await import('../services/build.service.js');
    const { publishApp } = await import('../services/app.service.js');
    (publishApp as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ id: 'a1', status: 'published' });
    await server.getHandler('app_publish')!({ id: 'a1' });
    expect(triggerBuild).toHaveBeenCalledOnce();
  });

  it('podcast_update_show updates the show and triggers a build', async () => {
    const { triggerBuild } = await import('../services/build.service.js');
    const { updatePodcast } = await import('../services/podcast.service.js');
    (updatePodcast as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ id: 'p1', title: '拾余光' });
    const res = await server.getHandler('podcast_update_show')!({ id: 'p1', title: '拾余光' }) as { isError?: boolean };
    expect(updatePodcast).toHaveBeenCalledWith('p1', expect.objectContaining({ title: '拾余光' }));
    expect(triggerBuild).toHaveBeenCalledOnce();
    expect(res.isError).toBeUndefined();
  });

  it('podcast_update_show returns isError and skips build when not found', async () => {
    const { triggerBuild } = await import('../services/build.service.js');
    const { updatePodcast } = await import('../services/podcast.service.js');
    (updatePodcast as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null);
    const res = await server.getHandler('podcast_update_show')!({ id: 'missing' }) as { isError?: boolean };
    expect(res.isError).toBe(true);
    expect(triggerBuild).not.toHaveBeenCalled();
  });

  it('podcast_update_episode rebuilds on publication and withdrawal but skips private edits', async () => {
    const { triggerBuild } = await import('../services/build.service.js');
    const { updateEpisodeWithVisibility } = await import('../services/episode.service.js');
    const edit = vi.mocked(updateEpisodeWithVisibility);
    const row = (status: string) => ({ id: 'e1', status }) as NonNullable<ReturnType<typeof edit>['row']>;

    // draft result → no rebuild
    edit.mockReturnValueOnce({ row: row('draft'), affectsSite: false });
    await server.getHandler('podcast_update_episode')!({ id: 'e1', summary: 's' });
    expect(triggerBuild).not.toHaveBeenCalled();

    // published result → rebuild
    edit.mockReturnValueOnce({ row: row('published'), affectsSite: true });
    await server.getHandler('podcast_update_episode')!({ id: 'e1', summary: 's2' });
    expect(triggerBuild).toHaveBeenCalledOnce();

    edit.mockReturnValueOnce({ row: row('draft'), affectsSite: true });
    const result = await server.getHandler('podcast_update_episode')!({ id: 'e1', status: 'draft' });
    expect(result).toEqual({ content: [{ type: 'text', text: JSON.stringify({ id: 'e1', status: 'draft' }) }] });
    expect(triggerBuild).toHaveBeenCalledTimes(2);
  });
});

describe('podcast_import_feed — show-metadata overwrite protection', () => {
  let server: ReturnType<typeof buildCapturingServer>;

  beforeEach(() => {
    vi.clearAllMocks();
    server = buildCapturingServer();
    registerTools(server);
  });

  it('importing into an existing show does NOT overwrite show metadata by default', async () => {
    const { getPodcast, updatePodcast } = await import('../services/podcast.service.js');
    const { upsertEpisodeByExternal } = await import('../services/episode.service.js');
    (getPodcast as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ id: 'p1', title: '拾余光' });

    await server.getHandler('podcast_import_feed')!({ feedUrl: 'http://x/rss', podcastId: 'p1' });

    expect(getPodcast).toHaveBeenCalledWith('p1');
    expect(updatePodcast).not.toHaveBeenCalled(); // cover/owner preserved
    expect(upsertEpisodeByExternal).toHaveBeenCalledTimes(1);
  });

  it('checks the whole feed before changing the show or any episode', async () => {
    const { getPodcast, updatePodcast, createPodcast } = await import('../services/podcast.service.js');
    const { checkFeedOwnership, upsertEpisodeByExternal } = await import('../services/episode.service.js');
    vi.mocked(getPodcast).mockResolvedValueOnce({ id: 'p2' } as NonNullable<Awaited<ReturnType<typeof getPodcast>>>);
    vi.mocked(checkFeedOwnership).mockImplementationOnce(() => { throw new Error('conflict'); });
    await expect(server.getHandler('podcast_import_feed')!({ feedUrl: 'http://x/rss', podcastId: 'p2', syncShow: true }))
      .rejects.toThrow('conflict');
    expect(checkFeedOwnership).toHaveBeenCalledWith('p2', 'rss', ['g1']);
    expect(updatePodcast).not.toHaveBeenCalled();
    expect(createPodcast).not.toHaveBeenCalled();
    expect(upsertEpisodeByExternal).not.toHaveBeenCalled();
  });

  it('syncShow=1 overwrites the show metadata from the feed', async () => {
    const { getPodcast, updatePodcast } = await import('../services/podcast.service.js');
    (getPodcast as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ id: 'p1' });

    await server.getHandler('podcast_import_feed')!({ feedUrl: 'http://x/rss', podcastId: 'p1', syncShow: 1 });

    expect(updatePodcast).toHaveBeenCalledWith('p1', expect.objectContaining({ ownerEmail: 'feed@x.com' }));
  });

  it('without a podcastId, creates a new show from the feed', async () => {
    const { createPodcast } = await import('../services/podcast.service.js');
    await server.getHandler('podcast_import_feed')!({ feedUrl: 'http://x/rss' });
    expect(createPodcast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Feed Show' }));
  });
});
