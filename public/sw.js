const CACHE_NAME = 'nesstip-shell-v4';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Safari-safe network-first handler (never passes cache:'no-store' on navigate requests
// and never intercepts /assets/*, /api/*, /auth/v1/*, or /rest/v1/*).
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith(self.location.origin)) return;
  if (
    req.url.includes('/rest/v1/') ||
    req.url.includes('/auth/v1/') ||
    req.url.includes('/api/') ||
    req.url.includes('/assets/')
  ) {
    return;
  }

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(() => caches.match('/index.html'))
    );
    return;
  }

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});

// Background Web Push notification handler (PWA)
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Nesstip UNNES',
    body: 'Ada pembaruan pesanan baru.',
    url: '/',
    tag: 'nesstip-order'
  };
  try {
    if (event.data) {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    }
  } catch {
    try {
      const text = event.data && event.data.text ? event.data.text() : '';
      if (text) payload.body = text;
    } catch {
      // ignore empty push payload
    }
  }

  event.waitUntil(
    self.registration
      .showNotification(payload.title, {
        body: payload.body,
        icon: '/logo-unnes-emblem.png',
        badge: '/logo-unnes-emblem.png',
        vibrate: [140, 60, 140],
        renotify: true,
        tag: payload.tag || 'nesstip-order',
        data: { url: payload.url || '/' }
      })
      .catch(() => {})
  );
});

// Open or focus Nesstip when user taps a push notification
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification && event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
