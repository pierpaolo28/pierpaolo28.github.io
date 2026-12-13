---
permalink: /sw.js
layout: null
sitemap: false
---
// The previous site registered a cache-first service worker at this URL.
// This replacement unregisters itself and clears its caches so returning
// visitors get the current site instead of a stale cached copy.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
    await self.registration.unregister();
    const clients = await self.clients.matchAll({ type: 'window' });
    clients.forEach((c) => c.navigate(c.url));
  })());
});
