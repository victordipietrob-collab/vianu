const shell = 'vianu-shell-v1';
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(shell)
      .then((c) =>
        c.addAll(['/offline.html', '/offline.js', '/unlock.js', '/style.css', '/icone.svg']),
      )
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const u = new URL(e.request.url);
  if (e.request.mode === 'navigate')
    e.respondWith(fetch(e.request).catch(() => caches.match('/offline.html')));
  else if (['/offline.js', '/unlock.js', '/style.css', '/icone.svg'].includes(u.pathname))
    e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});
