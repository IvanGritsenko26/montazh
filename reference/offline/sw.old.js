/* MontazhPWA — Service Worker v3 (фаза 2: офлайн-режим + лендинг)
 *
 * Стратегии:
 *  - Статика (оболочка PWA): cache-first с обновлением в фоне.
 *  - GET /api/*: network-first; при отсутствии сети — ответ из кэша
 *    (офлайн-чтение задач, объектов, ведомости).
 *  - Мутирующие /api/* (POST/PATCH/DELETE): только сеть — запись в офлайне
 *    идёт через очередь команд в IndexedDB (src/lib/offline/*).
 */

const CACHE = 'montazh-pwa-v6'
const API_CACHE = 'montazh-api-v3'
const PRECACHE = [
  '/',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== API_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // ---------- API ----------
  if (url.pathname.startsWith('/api/')) {
    if (request.method === 'GET') {
      // network-first с кэш-фолбэком: свежие данные, офлайн — из кэша
      event.respondWith(
        fetch(request)
          .then((res) => {
            if (res.ok) {
              const copy = res.clone()
              caches.open(API_CACHE).then((cache) => cache.put(request, copy))
            }
            return res
          })
          .catch(() =>
            caches.match(request).then(
              (cached) =>
                cached ||
                new Response(
                  JSON.stringify({ error: 'Офлайн: нет сохранённых данных' }),
                  { status: 503, headers: { 'Content-Type': 'application/json' } }
                )
            )
          )
      )
      return
    }
    // POST/PATCH/DELETE — только сеть (очередь команд на клиенте)
    event.respondWith(
      fetch(request).catch(() => new Response(
        JSON.stringify({ error: 'Офлайн: команда добавлена в очередь синхронизации' }),
        { status: 503, headers: { 'Content-Type': 'application/json' } }
      ))
    )
    return
  }

  // ---------- Статика: cache-first ----------
  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ||
        fetch(request).then((res) => {
          if (res.ok && request.method === 'GET') {
            const copy = res.clone()
            caches.open(CACHE).then((cache) => cache.put(request, copy))
          }
          return res
        })
    )
  )
})
