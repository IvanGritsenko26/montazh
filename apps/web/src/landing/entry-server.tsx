/** Пре-рендер посадок для поисковиков (scripts/prerender.mjs). */
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import { Landing } from './Landing';
import { SEGMENTS, type Segment } from './content';

export function render(segment: Segment): { html: string; title: string; description: string; path: string } {
  const c = SEGMENTS[segment];
  const html = renderToString(
    <StaticRouter location={c.path}>
      <Landing segment={segment} />
    </StaticRouter>,
  );
  return { html, title: c.title, description: c.description, path: c.path };
}

export const segments = Object.keys(SEGMENTS) as Segment[];
