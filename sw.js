const CACHE_NAME = 'lifeflow-pwa-v1.0.5 ';
const ASSETS = ['./', './index.html', './manifest.json'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request).catch(() => caches.match(e.request))
  );
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SHOW_ALERT') {
    const { title, body, taskId, tag } = e.data;
    e.waitUntil(
      self.registration.showNotification(title, {
        body,
        icon: './icon-192.png',
        badge: './icon-192.png',
        vibrate: [300, 150, 300, 150, 500],
        requireInteraction: true,
        tag: tag || 'lifeflow-alert',
        data: { taskId },
        actions: [
          { action: 'start_now', title: 'เริ่มทำเดี๋ยวนี้' },
          { action: 'snooze_30', title: 'เลื่อน 30 นาที' }
        ]
      })
    );
  }
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const action = e.action || 'open';
  const taskId = e.notification.data ? e.notification.data.taskId : null;

  e.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.postMessage({ type: 'NOTIF_ACTION', action, taskId });
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow('./index.html');
      }
    })
  );
});
