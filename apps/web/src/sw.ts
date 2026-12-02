/// <reference lib="webworker" />
/**
 * Service worker «Монтаж» (offline_and_sw):
 * - прекэш всех хэшированных ассетов + index.html + offline.html (версия = хэш сборки);
 * - навигация: NetworkFirst с таймаутом 3 с и cache: 'no-store' → index.html из прекэша → offline.html;
 * - мутации API не перехватываются (офлайн-логика — outbox в приложении, фаза 2);
 * - обновление только по согласию пользователя: SKIP_WAITING из тоста.
 */
import { cleanupOutdatedCaches, matchPrecache, precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { NetworkFirst } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';

declare const self: ServiceWorkerGlobalScope;

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

const NAV_TIMEOUT_MS = 3000;

registerRoute(
  ({ request, url }) => request.mode === 'navigate' && !url.pathname.startsWith('/api/'),
  async ({ request }) => {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), NAV_TIMEOUT_MS);
      const res = await fetch(request, { cache: 'no-store', signal: ctrl.signal });
      clearTimeout(timer);
      if (res.ok) return res;
      throw new Error(String(res.status));
    } catch {
      return (await matchPrecache('/index.html')) ?? (await matchPrecache('/offline.html')) ?? Response.error();
    }
  },
);

// Фаза 2: GET к API — NetworkFirst, кэш 7 дней.
registerRoute(
  ({ url, request }) => url.pathname.startsWith('/api/') && request.method === 'GET',
  new NetworkFirst({
    cacheName: 'api-runtime',
    networkTimeoutSeconds: 5,
    plugins: [new ExpirationPlugin({ maxAgeSeconds: 7 * 24 * 3600, maxEntries: 200 })],
  }),
);

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});
