/* Sampurna offline support.
 * - App shell and assets: cache-first (they are content-hashed).
 * - GET /api/*: network-first, falling back to the last saved answer.
 * - Client records (/api/clients) hold health notes: never cached.
 * - POST /api/dishes, /api/optimize and /api/pareto: network-first; answers are kept per request body,
 *   so plans calculated before still work without internet.
 * - Other POSTs (feedback, saved plans, price reports) are never cached.
 */
const VERSION = 'sampurna-v3'
const SHELL = ['/', '/index.html', '/logo.svg', '/manifest.webmanifest']

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

async function bodyKey(req) {
  const text = await req.clone().text()
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  const hex = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
  return new Request(`${new URL(req.url).pathname}?__body=${hex}`)
}

async function networkFirst(req, key) {
  const cache = await caches.open(VERSION)
  try {
    const res = await fetch(req)
    if (res.ok) cache.put(key, res.clone())
    return res
  } catch (err) {
    const hit = await cache.match(key)
    if (hit) return hit
    throw err
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return

  if (req.method === 'POST' && ['/api/dishes', '/api/optimize', '/api/pareto'].includes(url.pathname)) {
    e.respondWith(bodyKey(req).then((key) => networkFirst(req, key)))
    return
  }
  if (req.method !== 'GET' || url.pathname.startsWith('/api/clients')) return

  if (url.pathname.startsWith('/api/')) {
    e.respondWith(networkFirst(req, req))
    return
  }
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match('/index.html')))
    return
  }
  e.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok && (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/fonts/'))) {
            const copy = res.clone()
            caches.open(VERSION).then((c) => c.put(req, copy))
          }
          return res
        })
    )
  )
})
