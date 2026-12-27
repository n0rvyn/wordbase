import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { App } from './api';
import { createArtMirror } from './app-art';
import { heroShot, storeHref } from './app';
import { buildSoftwareApplicationLd } from './jsonld';

const icon = 'https://is1-ssl.mzstatic.com/image/thumb/one/512x512bb.png';
const shot = 'https://is5-ssl.mzstatic.com/image/thumb/two/1284x2778bb.png';
const app = {
  icon, slug: 'fixture', name: 'Fixture', appStoreId: '123', platform: 'iOS',
  screenshots: JSON.stringify([shot, '/uploads/own.png']),
} as App;
let root: string;
const fetcher = vi.fn<typeof fetch>();

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'wordbase-art-'));
  fetcher.mockReset();
  vi.stubGlobal('fetch', fetcher);
});
afterEach(async () => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  await rm(root, { recursive: true, force: true });
});

describe('static app artwork', () => {
  it('copies each URL once and reuses cached bytes in a separate offline build', async () => {
    const bytes = await readFile('public/favicon.png');
    fetcher.mockImplementation(async () => new Response(new Uint8Array(bytes)));
    const cache = join(root, 'cache');
    const output = join(root, 'build');
    const render = createArtMirror(output, cache);
    const [first, second] = await render([app, app]);
    expect(first).toEqual(second);
    expect(app.icon).toBe(icon);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[0][1]?.redirect).toBe('error');
    expect(first.icon).toMatch(/^\/app-art\/[a-f0-9]{64}\/512x512bb\.png$/);
    const shots = JSON.parse(first.screenshots!);
    expect(shots[1]).toBe('/uploads/own.png');
    expect(heroShot(shots, 'iOS')).toMatchObject({ device: 'phone', width: 1284, height: 2778 });
    expect(storeHref(first)).toEqual(storeHref(app));
    expect(buildSoftwareApplicationLd(first, 'https://example.org')).toMatchObject({ image: 'https://example.org' + first.icon });
    fetcher.mockRejectedValue(new Error('offline'));
    const next = join(root, 'staged');
    expect(await createArtMirror(next, cache)([app])).toEqual([first]);
    expect(fetcher).toHaveBeenCalledTimes(2);
    for (const path of [first.icon, shots[0]]) {
      expect(await readFile(join(output, path))).toEqual(bytes);
      expect(await readFile(join(next, path))).toEqual(bytes);
    }
  });

  it.each(['mkdir', 'rename'])('still ships downloaded images if cache %s fails', async (operation) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const bytes = await readFile('public/favicon.png');
    fetcher.mockResolvedValueOnce(new Response(new Uint8Array(bytes)));
    const output = join(root, 'build');
    // File/directory collisions reliably fail even if the build runs as root.
    const cache = join(root, 'cache');
    const key = createHash('sha256').update(icon).digest('hex');
    if (operation === 'mkdir') await writeFile(cache, 'untouched');
    else await mkdir(join(cache, key), { recursive: true });
    const [item] = await createArtMirror(output, cache)([{ ...app, screenshots: null }]);
    expect(item.icon).toMatch(/^\/app-art\//);
    expect(await readFile(join(output, item.icon!))).toEqual(bytes);
    if (operation === 'mkdir') expect(await readFile(cache, 'utf8')).toBe('untouched');
    else expect(await readdir(cache)).toEqual([key]);
    expect(warn).toHaveBeenCalledOnce();
  });

  it('leaves editorial URLs alone and excludes credentials, other origins, protocols and ports', async () => {
    const urls = ['/uploads/a.png', 'https://example.com/f.png', 'http://is1.mzstatic.com/a.png',
      'https://is1.mzstatic.com.other.org/a.png', 'https://user@is1.mzstatic.com/a.png',
      'https://is1.mzstatic.com:8080/a.png', 'https://is1.mzstatic.com/a.svg'];
    const input = { ...app, icon: null, screenshots: JSON.stringify(urls) };
    expect(await createArtMirror(root, join(root, 'cache'))([input])).toEqual([input]);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('leaves no poisoned files after invalid content, oversize responses or download failure', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    fetcher.mockResolvedValueOnce(new Response('<html>Not an image</html>'))
      .mockResolvedValueOnce(new Response('', { headers: { 'content-length': '999999999' } }))
      .mockRejectedValueOnce(new Error('offline'));
    const input = { ...app, screenshots: JSON.stringify([shot, shot + '?other']) };
    expect(await createArtMirror(root, join(root, 'cache'))([input])).toEqual([input]);
    expect(warn).toHaveBeenCalledTimes(3);
    expect(await readdir(root)).toEqual([]);
  });
});
