const CACHE_NAME = 'lifeflow-pwa-v1.4.7';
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

/* === sw.js — ADDON 82: Admin Direct Alert (วางต่อท้ายไฟล์ sw.js เดิม ห้ามแก้โค้ดเดิม) === */
(function addon82_sw() {
  const A82_DB = 'Addon82SessionVault';
  const A82_STORE = 'session';
  const A82_QUERY = '?orderBy=%22%24key%22&limitToLast=20';
  let a82_checking = false;
  let a82_loopTimer = null;

  function a82_readSession() {
    return new Promise((resolve) => {
      try {
        const req = indexedDB.open(A82_DB, 1);
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains(A82_STORE)) req.result.createObjectStore(A82_STORE);
        };
        req.onsuccess = () => {
          const db = req.result;
          const g = db.transaction(A82_STORE, 'readonly').objectStore(A82_STORE).get('current');
          g.onsuccess = () => { db.close(); resolve(g.result || null); };
          g.onerror = () => { db.close(); resolve(null); };
        };
        req.onerror = () => resolve(null);
      } catch (e) { resolve(null); }
    });
  }

  function a82_writeSession(value) {
    return new Promise((resolve) => {
      try {
        const req = indexedDB.open(A82_DB, 1);
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains(A82_STORE)) req.result.createObjectStore(A82_STORE);
        };
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction(A82_STORE, 'readwrite');
          if (value === null) tx.objectStore(A82_STORE).delete('current');
          else tx.objectStore(A82_STORE).put(value, 'current');
          tx.oncomplete = () => { db.close(); resolve(); };
          tx.onerror = () => { db.close(); resolve(); };
        };
        req.onerror = () => resolve();
      } catch (e) { resolve(); }
    });
  }

  async function a82_check() {
    if (a82_checking) return;
    a82_checking = true;
    try {
      const s = await a82_readSession();
      if (!s || !s.userKey || !s.dbUrl) return;
      const base = String(s.dbUrl).replace(/\/+$/, '');
      const res = await fetch(`${base}/adminAlerts/${s.userKey}.json${A82_QUERY}`);
      if (!res.ok) return;
      const data = await res.json();
      if (!data || typeof data !== 'object') return;
      const pending = Object.entries(data)
        .filter(([id, v]) => v && typeof v === 'object' && v.delivered !== true && v.notifiedSw !== true)
        .sort((a, b) => (Number(a[1].createdAt) || 0) - (Number(b[1].createdAt) || 0));
      for (const [id, v] of pending) {
        // มาร์กก่อนแสดง เพื่อกันเด้งซ้ำหากมีหลายรอบทำงานพร้อมกัน
        const mark = await fetch(`${base}/adminAlerts/${s.userKey}/${id}.json`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ notifiedSw: true, notifiedSwAt: Date.now() })
        });
        if (!mark.ok) continue;
        const urgent = v.priority === 'urgent';
        await self.registration.showNotification((urgent ? '🚨 ' : '📣 ') + (v.title || 'แจ้งเตือนจากแอดมิน'), {
          body: String(v.message || ''),
          icon: './icon-192.png',
          badge: './icon-192.png',
          tag: 'addon82-' + id,
          renotify: true,
          requireInteraction: urgent,
          vibrate: urgent ? [400, 150, 400, 150, 600] : [200, 100, 200],
          data: { addon82: true, alertId: id }
        });
      }
    } catch (e) {
      /* เงียบไว้ รอบหน้าลองใหม่ */
    } finally {
      a82_checking = false;
    }
  }

  // Best-effort: วนตรวจทุก 30 วิ ขณะ SW ยังไม่ถูกระบบหยุด
  function a82_startLoop() {
    if (a82_loopTimer) return;
    a82_loopTimer = setInterval(a82_check, 30000);
  }
  function a82_stopLoop() {
    if (a82_loopTimer) { clearInterval(a82_loopTimer); a82_loopTimer = null; }
  }

  self.addEventListener('periodicsync', (event) => {
    if (event.tag === 'addon82-alert-check') event.waitUntil(a82_check());
  });

  self.addEventListener('sync', (event) => {
    if (event.tag === 'addon82-alert-sync') event.waitUntil(a82_check());
  });

  self.addEventListener('message', (event) => {
    const d = event.data || {};
    if (d.type === 'ADDON82_SET_SESSION' && d.userKey && d.dbUrl) {
      event.waitUntil(a82_writeSession({ userKey: d.userKey, dbUrl: d.dbUrl, savedAt: Date.now() }).then(() => {
        a82_startLoop();
        return a82_check();
      }));
    } else if (d.type === 'ADDON82_CHECK_NOW') {
      event.waitUntil(a82_check());
    } else if (d.type === 'ADDON82_CLEAR') {
      a82_stopLoop();
      event.waitUntil(a82_writeSession(null));
    }
  });

  // หมายเหตุ: ไม่เพิ่ม notificationclick ซ้ำ — handler เดิมใน sw.js ปิดแจ้งเตือนและเปิด/โฟกัสแอปอยู่แล้ว
  // แอปจะแสดงแจ้งเตือนซ้ำเองจาก delivered !== true
})();
