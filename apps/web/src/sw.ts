/// <reference lib="webworker" />
/**
 * Service worker «Монтаж» (offline_and_sw):
 * - прекэш всех хэшированных ассетов + index.html + offline.html (версия = хэш сборки);
 * - навигация: NetworkFirst с таймаутом 3 с и cache: 'no-store' → index.html из прекэша → offline.html;
 * - запросы к API не перехватываются и не кэшируются;
 * - обновление только по согласию пользователя: SKIP_WAITING из тоста.
 */
import { cleanupOutdatedCaches, matchPrecache, precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';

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

// API не кэшируется: ответы личные (тариф, статус оплаты, синхронизация) и должны быть свежими.

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});
