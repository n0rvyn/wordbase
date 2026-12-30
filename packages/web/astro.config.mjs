import { fileURLToPath } from 'node:url';
import { readFileSync, existsSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';
import preact from '@astrojs/preact';

// Resolve once per build. The served artifact is authoritative even after rollback.
const live = new URL('./dist/index.html', import.meta.url);
const active = existsSync(live)
  ? readFileSync(live, 'utf8').match(/<html[^>]* data-site-theme="([a-z0-9-]+)"/)?.[1]
  : undefined;
const design = process.env.WORDBASE_THEME ?? active ?? 'classic';
if (!/^[a-z][a-z0-9-]*$/.test(design)) throw new Error('Invalid site theme');
const directory = fileURLToPath(new URL('./src/themes/' + design, import.meta.url));
const manifest = JSON.parse(readFileSync(directory + '/theme.json', 'utf8'));
if (manifest.id !== design) throw new Error('Site theme ID mismatch');

export default defineConfig({
  site: JSON.parse(readFileSync(new URL('../../content/site-origin.json', import.meta.url), 'utf8')).canonical,
  output: 'static',
  server: { port: 4321 },
  build: {
    outDir: './dist',
    format: 'file',
  },
  integrations: [tailwind(), preact(), {
    name: 'wordbase-app-art',
    hooks: {
      'astro:config:setup': ({ command, config, updateConfig }) => {
        if (command !== 'build') return;
        updateConfig({ vite: { define: {
          'import.meta.env.APP_ART_OUT': JSON.stringify(fileURLToPath(config.outDir)),
        } } });
      },
    },
  }],
  // Read the SINGLE repo-root .env (matches packages/api/src/env.ts) so the
  // client build picks up PUBLIC_SITE_URL regardless of build cwd.
  vite: {
    resolve: { alias: { '@design': directory } },
    envDir: fileURLToPath(new URL('../../', import.meta.url)),
    // Dev-only: uploaded media lives behind the API on :4100, but pages are
    // served from :4321, so a relative /uploads/* <img> would 404 in dev.
    // Proxy it to the API so dev mirrors prod (where Caddy serves /uploads).
    // `astro build` (static) ignores server.proxy — zero prod/build impact.
    server: {
      proxy: {
        '^/uploads/.*': { target: 'http://localhost:4100', changeOrigin: true },
      },
    },
  },
});
