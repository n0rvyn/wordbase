import type { TocEntry } from '../../lib/article';

// Editorial landmarks for the approved heading-free essay. Match the actual
// paragraph openings so future edits and translations cannot silently mislink.
const essays: Record<string, [string, string][]> = {
  'dev-log-14-shaobing': [
    ['什么样的 APP', '什么样的 App 算优秀'],
    ['所以，当我尝试弄明白', '从一道好菜说起'],
    ['剩下的就是我想重点讨论', '外观和功能'],
    ['这是我在把 APP 和餐厅', '从摆摊到做外卖'],
    ['所以，对比个体餐厅', '独立开发者的三条出路'],
  ],
};
export function outline(slug: string, html: string, toc: TocEntry[]) {
  if (toc.length || !Object.hasOwn(essays, slug)) return { html, toc };
  const entries = essays[slug];
  const result: TocEntry[] = [];
  const marked = html.replace(/<p>([^<]*)/g, (full, start: string) => {
    const entry = entries[result.length];
    if (!entry || !start.startsWith(entry[0])) return full;
    const id = 'cafe-section-' + (result.length + 1);
    result.push({ id, text: entry[1], level: 2 });
    return '<p id="' + id + '">' + start;
  });
  return result.length === entries.length ? { html: marked, toc: result } : { html, toc };
}

export const inlineTitle = false;
