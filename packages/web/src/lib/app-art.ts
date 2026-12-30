import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { imageMetadata } from 'astro/assets/utils';
import type { App } from './api';
import { parseJsonArray } from './app';

// Only mirror Apple renditions. Never follow a redirect or use URL text as a
// filesystem path. The final size segment is also the gallery's device hint.
function rendition(raw: string) {
  let url: URL;
  try { url = new URL(raw); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      !/^[a-z0-9-]+\.mzstatic\.com$/i.test(url.hostname)) return null;
  const name = /\/(\d+x\d+bb)\.(png|jpe?g|webp)$/i.exec(url.pathname);
  const ext = /\.(png|jpe?g|webp)$/i.exec(url.pathname)?.[1].toLowerCase();
  if (!ext) return null;
  const hash = createHash('sha256').update(url.href).digest('hex');
  return { url, hash, filename: `${name?.[1] ?? 'image'}.${ext}`, format: ext === 'jpeg' ? 'jpg' : ext };
}

const maxBytes = 16 * 1024 * 1024;

async function download(url: URL, signal: AbortSignal): Promise<Buffer> {
  const res = await fetch(url, { redirect: 'error', signal });
  if (!res.ok || !res.body || Number(res.headers.get('content-length')) > maxBytes) {
    await res.body?.cancel();
    throw new Error('Artwork unavailable or too large');
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = res.body.getReader();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) {
      await reader.cancel();
      throw new Error('Artwork too large');
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

// A single build shares downloads across pages, locales and themes. Copy into
// the actual Astro output (including staged releases), never the served tree.
export function createArtMirror(outDir: string, cacheDir: string) {
  const paths = new Map<string, Promise<string>>();
  const budget = AbortSignal.timeout(60_000);

  async function copy(raw: string, art: NonNullable<ReturnType<typeof rendition>>) {
    const { url, hash, filename, format } = art;
    const cached = join(cacheDir, hash);
    const valid = async (bytes: Buffer) => {
      const meta = await imageMetadata(bytes, filename);
      return meta.format === format;
    };
    let bytes: Buffer | undefined;
    try {
      const data = await readFile(cached);
      if (await valid(data)) bytes = data;
    } catch { /* cold or invalid cache */ }
    if (!bytes) {
      try {
        bytes = await download(url, AbortSignal.any([budget, AbortSignal.timeout(8000)]));
        if (!await valid(bytes)) throw new Error('Unexpected artwork format');
      } catch {
        // A cold build during an outage must not block unrelated publications.
        console.warn(`[app-art] Could not mirror ${hash}, retaining source URL`);
        return raw;
      }
      // A concurrent or interrupted build must never expose a partial cache entry.
      // A read-only cache is fine as long as we can write the new site below.
      const pending = `${cached}.${randomUUID()}.tmp`;
      try {
        await mkdir(cacheDir, { recursive: true });
        await writeFile(pending, bytes, { flag: 'wx' });
        await rename(pending, cached);
      } catch {
        await unlink(pending).catch(() => {});
        console.warn(`[app-art] Could not cache ${hash}, using downloaded image`);
      }
    }
    const dir = join(outDir, 'app-art', hash);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, filename), bytes);
    return `/app-art/${hash}/${filename}`;
  }

  function mirror(raw: string): Promise<string> {
    const art = rendition(raw);
    if (!art) return Promise.resolve(raw);
    if (!paths.has(raw)) paths.set(raw, copy(raw, art));
    return paths.get(raw)!;
  }

  return async (apps: App[]) => {
    const result: App[] = [];
    for (const app of apps) {
      const icon = app.icon && await mirror(app.icon);
      const shots = parseJsonArray<string>(app.screenshots);
      for (let i = 0; i < shots.length; i++) shots[i] = await mirror(shots[i]);
      result.push({ ...app, icon, screenshots: shots.length ? JSON.stringify(shots) : app.screenshots });
    }
    return result;
  };
}
