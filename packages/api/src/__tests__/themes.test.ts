import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import bcrypt from 'bcryptjs';
import { app } from '../app.js';
import { db } from '../db/index.js';
import { apiKeys } from '../db/schema.js';
import { themeService } from '../services/themes.service.js';

const root = mkdtempSync(join(tmpdir(), 'wb-themes-'));
const api = themeService(root);
const preview = join(root, 'packages/web/.theme-state/preview');
const key = 'onlyread-themes';
beforeAll(async () => {
  await db
    .insert(apiKeys)
    .values({
      id: 'reader',
      name: 'read',
      permissions: '["settings:read"]',
      keyPrefix: key.slice(0, 8),
      keyHash: await bcrypt.hash(key, 4),
      createdAt: 1,
    });
  for (const dir of [
    'packages/web/src/themes/classic',
    'packages/web/dist',
    'packages/api/data',
    'packages/web/.theme-state/preview/_astro',
  ])
    mkdirSync(join(root, dir), { recursive: true });
  const design = join(root, 'packages/web/src/themes/classic');
  writeFileSync(
    join(design, 'theme.json'),
    JSON.stringify({ id: 'classic', name: 'Classic', version: '1', description: 'Demo' }),
  );
  for (const file of ['Home.astro', 'Lead.astro', 'Article.astro', 'Frame.astro', 'Player.astro', 'outline.ts'])
    writeFileSync(join(design, file), '');
  writeFileSync(join(root, 'packages/web/dist/index.html'), '<html data-site-theme="julian-cafe">');
  return () => rmSync(root, { recursive: true, force: true });
});
afterEach(() => rmSync(join(root, 'packages/api/data/.theme-request'), { force: true }));

describe('site theme publishing', () => {
  it('requires credentials and distinguishes reading and activating', async () => {
    const path = '/api/settings/themes';
    expect((await app.request(path)).status).toBe(401);
    expect((await app.request(path + '/preview')).status).toBe(401);
    const headers = { Authorization: 'Bearer ' + key };
    const result = await app.request(path, { headers });
    expect(result.status).toBe(200);
    expect(((await result.json()) as any).themes.map((t: any) => t.id)).toEqual(
      expect.arrayContaining(['classic', 'julian-cafe']),
    );
    expect((await app.request(path, { method: 'POST', headers })).status).toBe(403);
  });
  it('rejects path-like IDs and conflicting requests without replacing the active theme', () => {
    for (const name of ['../classic', 'unknown', 'classic/', '', null])
      expect(() => api.queue('activate', name)).toThrow();
    expect(() => api.queue('install', 'classic')).toThrow();
    const job = api.queue('activate', 'classic');
    expect(api.status()).toMatchObject({ active: 'julian-cafe', job: { ...job, status: 'requested' } });
    expect(() => api.queue('preview', 'classic')).toThrow(/progress/);
    expect(api.status().job?.id).toBe(job.id);
  });
  it('serves only public HTML and CSS for the latest successfully prepared preview', () => {
    writeFileSync(
      join(preview, '../status.json'),
      JSON.stringify({ id: 'demo', theme: 'classic', action: 'preview', status: 'success' }),
    );
    writeFileSync(join(preview, 'index.html'), '<html data-site-theme="classic"><link href="/_astro/theme.css">');
    writeFileSync(join(preview, '_astro/theme.css'), 'body{}');
    expect(api.preview('demo', '/').styles['/_astro/theme.css']).toBe('body{}');
    expect(() => api.preview('expired', '/')).toThrow();
    for (const path of [
      '/../index',
      '/admin',
      '//admin/settings',
      '/foo/../admin',
      '/.private',
      '/missing',
      '/\\admin',
    ])
      expect(() => api.preview('demo', path)).toThrow();
  });
});
