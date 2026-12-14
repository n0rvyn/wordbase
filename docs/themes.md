# Public site themes

In Admin → Settings → Appearance · Themes, choose Preview to browse a private build. Switch viewport and color mode there. Scripts, submissions and external links are disabled. The next job expires this preview. Activate publishes after a fresh build. Switch back rebuilds the previous design with current content. Neither action restores a database snapshot. Visitor light and dark preferences remain separate.

## Adding a theme

Copy packages/web/src/themes/classic into a new directory. Use a lowercase ID starting with a letter and containing only letters, digits and hyphens. Match theme.json id to the directory name. Set name, version and description. Include preview.webp from a rendered homepage. Keep other assets local to the theme.

- Frame.astro wraps the shared page and footer slots. An independent scroll viewport uses data-reading-pane.
- Home.astro renders the localized homepage. Lead.astro handles section introductions. Player.astro receives src and title.
- Article.astro arranges the article, back, tools and comments slots. Export inlineTitle from outline.ts to choose the shared heading or render one heading in Article. Export outline(slug, html, toc) to return HTML and matching heading links. Keep the original article content intact.
- Keep routing, canonical URLs, feeds, admin, authentication and content access shared. Scope styles to the design. Copy the existing prop signatures. Themes are reviewed source code shipped with the site. Admin cannot upload executable templates.

With the local API running, build into a separate directory using
`WORDBASE_THEME=julian-cafe pnpm --filter web build --outDir "$PWD/.preview/theme-check"`.
Check both languages, narrow screens, dark mode, article navigation, search and audio before release. Run the API and web tests and `python3 scripts/test-theme-release.py`. Deploy the source with the normal application release. The settings list discovers complete theme directories automatically.

## Publishing

The API requires settings:read for status and preview, settings:write for requests. POST /api/settings/themes accepts action (preview or activate) and theme (installed ID). A 202 response means queued. Poll GET /api/settings/themes for the same job ID and check active. Only one request can run at a time.

The WordBase path unit watches .theme-request separately from content rebuilds. Both workers use the release lock. Private builds and the prior output reside in packages/web/.theme-state outside dist. Activation validates routes and assets, swaps directories on the same filesystem, then checks public pages. Failed readback swaps the former site back. Ordinary builds read the served homepage marker, defaulting to Classic on first installation. Keep the active and previous packages installed. Investigate failed requests in the WordBase rebuild service log before retrying.
