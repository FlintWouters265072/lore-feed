// Offline cache. vite.config.ts fills in the two placeholders on each build,
// so every deploy gets its own cache and the previous one is deleted.
const PREFIX = 'lore-feed-'
const CACHE = PREFIX + '02e3b3afafa7'
const FILES = ["./apple-touch-icon.png","./assets/index-DLPt9a__.css","./assets/index-XKzrW7dx.js","./assets/web-Bfh3vWFa.js","./assets/web-CqhSjpxN.js","./icon-192.png","./icon-512.png","./icon.svg","./","./manifest.webmanifest"]

self.addEventListener('install', (e) => {
  // No skipWaiting: tabs still running the previous build keep their files until they close.
  e.waitUntil(
    caches.open(CACHE).then((c) =>
      // Names under assets/ change with their content; anything else must skip the browser's HTTP cache.
      c.addAll(FILES.map((f) => new Request(f, f.startsWith('./assets/') ? {} : { cache: 'reload' }))),
    ),
  )
})

self.addEventListener('activate', (e) => {
  // Other sites on the same github.io address share this storage, so only touch our own caches.
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

async function store(key, res) {
  if (res.ok) await (await caches.open(CACHE)).put(key, res)
}

self.addEventListener('fetch', (e) => {
  const req = e.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== location.origin) return

  if (req.mode === 'navigate') {
    const root = new URL('./', location.href).pathname
    // A shared card's own page (card/<id>/) isn't cached: offline, open that card in the app instead.
    const card = url.pathname.startsWith(root) && url.pathname.slice(root.length).match(/^card\/([^/]+)\/?$/)
    if (card) {
      e.respondWith(fetch(req).catch(() => Response.redirect(`${root}#/card/${card[1]}`)))
      return
    }
    // Network first, for the app page only. Any other page goes straight to the network.
    if (url.pathname !== root && url.pathname !== root + 'index.html') return
    e.respondWith(
      fetch(req)
        .then((res) => { e.waitUntil(store('./', res.clone())); return res })
        .catch(async () => (await (await caches.open(CACHE)).match('./')) || Response.error()),
    )
    return
  }

  // Cache first for everything else.
  e.respondWith(
    caches.open(CACHE).then((c) => c.match(req)).then((hit) => hit || fetch(req).then((res) => {
      e.waitUntil(store(req, res.clone()))
      return res
    })),
  )
})
