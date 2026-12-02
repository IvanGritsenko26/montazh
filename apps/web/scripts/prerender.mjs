/**
 * Пре-рендер посадок: dist/main.html («/»), dist/shchit/index.html, dist/brigada/index.html.
 * Приложение потом рендерится поверх (createRoot), поэтому разметка — только для поисковиков
 * и первого экрана без JS. Запускается после `vite build` и `vite build --ssr`.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const ssr = join(root, 'dist-ssr', 'entry-server.js');
const { render, segments } = await import(pathToFileURL(ssr).href);
const template = readFileSync(join(dist, 'index.html'), 'utf8');
const site = (process.env.VITE_SITE_URL || '').replace(/\/$/, '');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

const paths = [];
for (const seg of segments) {
  const { html, title, description, path } = render(seg);
  paths.push(path);
  const head = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    `<meta property="og:image" content="${site}/og.png" />`,
    site ? `<link rel="canonical" href="${site}${path}" />` : '',
  ].join('\n    ');
  const page = template
    .replace(/<title>[\s\S]*?<\/title>\s*<meta name="description"[^>]*>/, head)
    .replace('<div id="root"></div>', `<div id="root">${html}</div>`);
  const out = path === '/' ? join(dist, 'main.html') : join(dist, path.slice(1), 'index.html');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, page);
  console.log(`пре-рендер ${path} → ${out.replace(root + '/', '')} (${Math.round(page.length / 1024)} КБ)`);
}
rmSync(join(root, 'dist-ssr'), { recursive: true, force: true });

// Карта сайта и robots.txt с адресом карты — чтобы Яндекс и Google нашли все посадки.
// Без VITE_SITE_URL (локальная сборка) остаётся robots.txt из public/.
if (site) {
  const today = new Date().toISOString().slice(0, 10);
  const urls = paths
    .map((p) => `  <url>\n    <loc>${site}${p}</loc>\n    <lastmod>${today}</lastmod>\n    <priority>${p === '/' ? '1.0' : '0.8'}</priority>\n  </url>`)
    .join('\n');
  writeFileSync(
    join(dist, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
  );
  writeFileSync(
    join(dist, 'robots.txt'),
    `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${site}/sitemap.xml\n`,
  );
  console.log(`карта сайта: ${paths.length} адреса → dist/sitemap.xml, robots.txt`);
}
