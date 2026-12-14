import { randomUUID } from 'node:crypto';
import { existsSync, linkSync, readFileSync, readdirSync, realpathSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { REPO_ROOT } from '../paths.js';

type Action = 'preview' | 'activate';
type Request = { id: string; action: Action; theme: string };
type Result = Request & { status: 'building' | 'success' | 'failed'; error?: string };
type Manifest = { id: string; name: string; description: string; version: string };
export class ThemeError extends Error {}

export function themeService(root: string) {
  const web = join(root, 'packages/web');
  const registry = join(web, 'src/themes');
  const state = join(web, '.theme-state');
  const request = join(root, 'packages/api/data/.theme-request');
  const read = (file: string) => readFileSync(file, 'utf8');
  function optional<T>(file: string): T | null {
    try {
      return JSON.parse(read(file));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw e;
    }
  }
  function installed(): Manifest[] {
    return readdirSync(registry, { withFileTypes: true }).flatMap((entry) => {
      if (!entry.isDirectory() || !/^[a-z][a-z0-9-]*$/.test(entry.name)) return [];
      const dir = join(registry, entry.name);
      const meta = optional<Manifest>(join(dir, 'theme.json'));
      if (
        !meta ||
        meta.id !== entry.name ||
        ![meta.name, meta.description, meta.version].every((v) => typeof v === 'string') ||
        !existsSync(join(dir, 'outline.ts')) ||
        !['Frame', 'Article', 'Home', 'Lead', 'Player'].every((f) => existsSync(join(dir, f + '.astro')))
      )
        return [];
      return [{ id: meta.id, name: meta.name, description: meta.description, version: meta.version }];
    });
  }
  function active(dir: string) {
    const file = join(dir, 'index.html');
    return existsSync(file)
      ? (read(file).match(/<html[^>]* data-site-theme="([a-z0-9-]+)"/)?.[1] ?? 'classic')
      : null;
  }
  function status() {
    const pending = optional<Request>(request);
    const result = optional<Result>(join(state, 'status.json'));
    const job = pending && pending.id !== result?.id ? { ...pending, status: 'requested' } : result;
    return {
      themes: installed(),
      active: active(join(web, 'dist')),
      previous: active(join(state, 'previous')),
      job,
    };
  }
  function queue(action: unknown, theme: unknown) {
    if (
      (action !== 'preview' && action !== 'activate') ||
      typeof theme !== 'string' ||
      !installed().some((t) => t.id === theme)
    )
      throw new ThemeError('Choose an installed theme and a valid action.');
    const job: Request = { id: randomUUID(), action, theme };
    const temp = request + '.' + job.id;
    writeFileSync(temp, JSON.stringify(job), { flag: 'wx', mode: 0o600 });
    try {
      linkSync(temp, request);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'EEXIST')
        throw new ThemeError('Another theme request is in progress.');
      throw e;
    } finally {
      unlinkSync(temp);
    }
    return job;
  }
  // Return only public pages and their compiled CSS. Never mount a private build as static files.
  function preview(id: string, path: string) {
    const result = optional<Result>(join(state, 'status.json'));
    if (!result || result.id !== id || result.action !== 'preview' || result.status !== 'success')
      throw new ThemeError('Preview expired. Request another preview.');
    if (
      !path.startsWith('/') ||
      /[\\?#\x00-\x1f]/.test(path) ||
      path.split('/').some((s) => s.startsWith('.')) ||
      /^\/+admin(?:[/.]|$)/i.test(path)
    )
      throw new ThemeError('Invalid preview path.');
    const dir = realpathSync(join(state, 'preview'));
    function inside(name: string) {
      const file = realpathSync(join(dir, name));
      if (!file.startsWith(dir + sep)) throw new ThemeError('Invalid preview file.');
      return read(file);
    }
    const page = path.replace(/\/$/, '').replace(/\.html$/, '') || '/index';
    let html: string;
    try {
      html = inside(page + '.html');
    } catch {
      throw new ThemeError('No preview for this path.');
    }
    if (!html.includes('data-site-theme="' + result.theme + '"')) throw new ThemeError('Not a public theme page.');
    const styles: Record<string, string> = {};
    for (const match of html.matchAll(/href="(\/_astro\/[\w.-]+\.css)"/g)) styles[match[1]] = inside(match[1]);
    return { html, styles };
  }
  return { status, queue, preview };
}
export const themes = themeService(REPO_ROOT);
