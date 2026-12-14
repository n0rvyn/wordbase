import type { TocEntry } from '../../lib/article';
export function outline(_slug: string, html: string, toc: TocEntry[]) {
  return { html, toc };
}

export const inlineTitle = true;
