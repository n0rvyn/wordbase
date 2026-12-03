import { observation } from '../services/observation.service.js';
import { Hono } from 'hono';
import { authMiddleware, requireScope } from '../middleware/index.js';
import * as analyticsService from '../services/analytics.service.js';
import type { AppEnv } from '../types.js';

export const analyticsRouter = new Hono<AppEnv>();

// Normalize the client-supplied anonymous visitor id from the public, unauthenticated
// pageview beacon. Attacker-controllable: accept only a non-empty string ≤ 64 chars
// (a UUID is 36); anything else → undefined so the row falls back to ip_hash. The value
// is bound through Drizzle's parameterized insert, so it is never interpolated into SQL.
export function normalizeVisitorId(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const v = raw.trim();
  return v.length >= 1 && v.length <= 64 ? v : undefined;
}

// POST /pageview - Record page view (public, no auth)
analyticsRouter.post('/pageview', async (c) => {
  const body = await c.req.json();
  if (!body.path) {
    return c.json({ error: { code: 'BAD_REQUEST', message: 'path is required' } }, 400);
  }

  const ipAddress = c.req.header('x-forwarded-for') || c.req.header('x-real-ip') || 'unknown';
  const userAgent = c.req.header('user-agent') || 'unknown';

  const record = await analyticsService.recordPageView({
    path: body.path,
    referrer: body.referrer,
    userAgent,
    ipAddress,
    visitorId: normalizeVisitorId(body.visitorId),
    measureReading: body.measureReading === true && typeof body.path === 'string',
  });

  return c.json({
    success: true, id: record.id,
    ...(record.readingToken ? { readingToken: record.readingToken } : {}),
  }, 201);
});

analyticsRouter.post('/article-engagement', async (c) => {
  const body = await c.req.json().catch(() => null);
  const token = body?.readingToken;
  if (typeof token !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(token)) {
    return c.json({ error: { code: 'BAD_REQUEST', message: 'A reading token is required' } }, 400);
  }
  analyticsService.recordArticleEngagement(token);
  return c.body(null, 204);
});

// POST /share - Record a share-button click (public, no auth)
analyticsRouter.post('/share', async (c) => {
  const body = await c.req.json();
  if (!body.path || !body.target) {
    return c.json({ error: { code: 'BAD_REQUEST', message: 'path and target are required' } }, 400);
  }

  const ipAddress = c.req.header('x-forwarded-for') || c.req.header('x-real-ip') || 'unknown';
  const record = await analyticsService.recordShare({
    path: body.path,
    target: body.target,
    ipAddress,
  });

  if (!record) {
    return c.json({ error: { code: 'BAD_REQUEST', message: 'invalid share target' } }, 400);
  }
  return c.json({ success: true, id: record.id }, 201);
});

// GET /overview - Analytics overview (auth required)
analyticsRouter.get('/overview', authMiddleware, requireScope('analytics:read'), async (c) => {
  const overview = await analyticsService.getOverview();
  c.header('X-Wordbase-Observation',JSON.stringify(observation('overview')));
  return c.json(overview);
});

// GET /posts/:id - Per-post stats (auth required)
analyticsRouter.get('/posts/:id', authMiddleware, requireScope('analytics:read'), async (c) => {
  const result = await analyticsService.getPostPageViews(c.req.param('id'), c.req.query('days') ? Math.max(1,Math.min(365,Math.floor(Number(c.req.query('days')))||30)) : undefined);
  if (!result) return c.json({ error: { code: 'NOT_FOUND', message: 'Post not found' } }, 404);
  return c.json(result);
});
