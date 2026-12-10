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

/* === sw.js — ADDON 89: Background System Notification (a89_) ===
   วางบล็อกนี้ใน sw.js "ก่อน" self.addEventListener('notificationclick', ...) เดิม
   (ต้องอยู่ก่อน เพื่อให้ stopImmediatePropagation กัน handler เดิมได้) ห้ามแก้โค้ดเดิม
   - รับ periodicsync / sync tag 'a89-bg-schedule-check' และ message A89_PING / A89_CHECK / A89_TEST
   - อ่าน IndexedDB 'a89_BgNotifyVault' (store 'kv': session, queue, notifiedKeys, forumTs) ที่ส่วนที่ 89 ฝั่งหน้าเว็บเขียนไว้
   - ถ้าเคยใช้ importScripts('./a89-sw-bg.js') ให้ลบออก (มี guard self.a89_swInstalled กันซ้ำอยู่แล้ว) */
(function a89_swInit() {
  'use strict';
  if (self.a89_swInstalled) return;
  self.a89_swInstalled = true;

  const A89_DB = 'a89_BgNotifyVault';
  const A89_STORE = 'kv';
  const A89_PERIODIC_TAG = 'a89-bg-schedule-check';
  const A89_GRACE_MS = 20 * 60 * 1000;        // แจ้งย้อนหลังได้ไม่เกิน 20 นาทีหลังเวลาเป้าหมาย
  const A89_FORUM_MIN_GAP_MS = 60 * 1000;     // ดึงกระทู้ไม่ถี่กว่า 1 ครั้ง/นาที
  const A89_KEEP_KEYS_MS = 3 * 24 * 3600 * 1000;
  const A89_FETCH_TIMEOUT_MS = 8000;
  const A89_DEFAULT_DB = 'https://lifeflow-16cb8-default-rtdb.asia-southeast1.firebasedatabase.app';

  /* ------------------------- IndexedDB ------------------------- */
  function a89_idbOpen() {
    return new Promise(function (resolve, reject) {
      let req;
      try { req = indexedDB.open(A89_DB, 1); } catch (e) { reject(e); return; }
      req.onupgradeneeded = function () {
        if (!req.result.objectStoreNames.contains(A89_STORE)) req.result.createObjectStore(A89_STORE);
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }
  async function a89_idbGet(key) {
    const db = await a89_idbOpen();
    return new Promise(function (resolve, reject) {
      const tx = db.transaction(A89_STORE, 'readonly');
      const rq = tx.objectStore(A89_STORE).get(key);
      rq.onsuccess = function () { resolve(rq.result); };
      rq.onerror = function () { reject(rq.error); };
      tx.oncomplete = function () { db.close(); };
    });
  }
  /* อ่าน-แก้-เขียนภายใน transaction เดียว เพื่อไม่ให้ชนกับหน้าเว็บที่เขียน notifiedKeys พร้อมกัน */
  async function a89_idbMerge(key, fn) {
    const db = await a89_idbOpen();
    return new Promise(function (resolve, reject) {
      const tx = db.transaction(A89_STORE, 'readwrite');
      const st = tx.objectStore(A89_STORE);
      const rq = st.get(key);
      rq.onsuccess = function () {
        let next;
        try { next = fn(rq.result); } catch (e) { next = rq.result; }
        st.put(next, key);
      };
      tx.oncomplete = function () { db.close(); resolve(); };
      tx.onerror = function () { db.close(); reject(tx.error); };
      tx.onabort = function () { db.close(); reject(tx.error); };
    });
  }

  /* ------------------------- Helpers ------------------------- */
  function a89_sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function a89_perm() {
    try { return self.Notification ? self.Notification.permission : 'denied'; } catch (e) { return 'denied'; }
  }
  async function a89_hasVisibleClient() {
    try {
      const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      return list.some(function (c) { return c.visibilityState === 'visible'; });
    } catch (e) { return false; }
  }
  async function a89_fetchJson(url) {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctl ? setTimeout(function () { ctl.abort(); }, A89_FETCH_TIMEOUT_MS) : null;
    try {
      const res = await fetch(url, { cache: 'no-store', signal: ctl ? ctl.signal : undefined });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  function a89_dbBase(session) {
    const raw = (session && (session.FIREBASE_DB_URL || session.dbUrl)) || A89_DEFAULT_DB;
    return String(raw).replace(/\/+$/, '');
  }
  function a89_show(title, body, tag, extra) {
    const data = Object.assign({ a89: true, url: './' }, (extra && extra.data) || {});
    const urgent = !!(extra && extra.urgent);
    return self.registration.showNotification(title, {
      body: body,
      icon: './logo.png',
      badge: './logo.png',
      tag: tag,
      renotify: true,
      requireInteraction: true,
      vibrate: urgent ? [500, 200, 500, 200, 500] : [300, 150, 300],
      silent: false,
      data: data
    });
  }
  async function a89_markNotified(key) {
    await a89_idbMerge('notifiedKeys', function (cur) {
      const map = cur && typeof cur === 'object' ? cur : {};
      const now = Date.now();
      Object.keys(map).forEach(function (k) { if (now - Number(map[k] || 0) > A89_KEEP_KEYS_MS) delete map[k]; });
      map[key] = now;
      return map;
    });
  }

  /* ------------------------- 1) คิวเวลาเรียน/งาน ------------------------- */
  async function a89_checkQueue(session, visible, notified) {
    const queue = await a89_idbGet('queue');
    if (!Array.isArray(queue)) return 0;
    const now = Date.now();
    let shown = 0;
    for (let i = 0; i < queue.length; i++) {
      const ev = queue[i];
      if (!ev || !ev.key || !ev.ts) continue;
      if (ev.ts > now || now - ev.ts > A89_GRACE_MS) continue;
      if (notified[ev.key]) continue;
      if (visible) continue; // เปิดแอปอยู่: ให้ส่วนที่ 83 แจ้งในแอปแทน (ไม่ mark เพื่อไม่ให้พลาดถ้าออกจากแอปทันที)
      try {
        await a89_show(ev.title, ev.body, ev.tag || ('a89-' + ev.key), {});
        await a89_markNotified(ev.key);
        notified[ev.key] = now;
        shown++;
      } catch (e) {}
    }
    return shown;
  }

  /* ------------------------- 2) adminAlerts ------------------------- */
  async function a89_checkAdminAlerts(session, visible, notified) {
    if (!session.userKey) return 0;
    const base = a89_dbBase(session);
    const url = base + '/adminAlerts/' + session.userKey + '.json?orderBy=%22%24key%22&limitToLast=20';
    const data = await a89_fetchJson(url);
    if (!data || typeof data !== 'object') return 0;
    const fresh = Object.keys(data)
      .map(function (id) { return { id: id, v: data[id] }; })
      .filter(function (x) {
        return x.v && typeof x.v === 'object' && x.v.delivered !== true && x.v.notifiedSw !== true && !notified['a89|admin|' + x.id];
      })
      .sort(function (a, b) { return (Number(a.v.createdAt) || 0) - (Number(b.v.createdAt) || 0); });
    let shown = 0;
    for (let i = 0; i < fresh.length; i++) {
      const x = fresh[i];
      if (visible) break; // เปิดแอปอยู่: ส่วนที่ 82 โพลล์และแสดงในแอปอยู่แล้ว
      const urgent = x.v.priority === 'urgent';
      const title = (urgent ? '🚨 ' : '📣 ') + String(x.v.title || 'แจ้งเตือนจากแอดมิน');
      try {
        /* มาร์ก notifiedSw ก่อนแสดง (เหมือนส่วนที่ 82) และใช้ tag เดียวกับ addon82 เพื่อไม่ให้เด้งซ้อนกัน
           ไม่แตะ delivered — ส่วนที่ 82 จะแสดงแจ้งเตือนค้างในแอปอีกครั้งเมื่อผู้ใช้เปิดแอป */
        const mark = await fetch(base + '/adminAlerts/' + session.userKey + '/' + encodeURIComponent(x.id) + '.json', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ notifiedSw: true, notifiedSwAt: Date.now() })
        });
        if (!mark.ok) continue;
        await a89_show(title, String(x.v.message || ''), 'addon82-' + x.id, { urgent: urgent });
        await a89_markNotified('a89|admin|' + x.id);
        notified['a89|admin|' + x.id] = Date.now();
        shown++;
      } catch (e) {}
    }
    return shown;
  }

  /* ------------------------- 3) กระทู้ใหม่ (publicThreads) ------------------------- */
  async function a89_checkForum(session, visible) {
    const meta = (await a89_idbGet('forumMeta')) || {};
    const now = Date.now();
    if (now - Number(meta.lastFetchAt || 0) < A89_FORUM_MIN_GAP_MS) return 0;
    const forumTs = await a89_idbGet('forumTs'); // { uid, ts } ซิงก์กับ localStorage ของส่วนที่ 83 ฝั่งหน้าเว็บ
    const data = await a89_fetchJson(a89_dbBase(session) + '/publicThreads.json');
    await a89_idbMerge('forumMeta', function (cur) { return Object.assign({}, cur || {}, { lastFetchAt: Date.now() }); });
    if (!data || typeof data !== 'object') return 0;

    const lastTs = forumTs && forumTs.uid === session.uid ? Number(forumTs.ts || 0) : 0;
    const hasBaseline = !!(forumTs && forumTs.uid === session.uid && forumTs.ts);
    let newest = lastTs;
    const fresh = [];
    Object.keys(data).forEach(function (tid) {
      const th = data[tid];
      if (!th || typeof th !== 'object') return;
      const created = Number(th.createdAt || 0);
      if (!created) return;
      if (created > newest) newest = created;
      if (created > lastTs) fresh.push(Object.assign({ id: tid }, th, { createdAt: created }));
    });

    if (!hasBaseline) { // ครั้งแรก: ตั้งจุดอ้างอิงเฉยๆ ไม่แจ้งย้อนหลัง
      await a89_idbMerge('forumTs', function () { return { uid: session.uid, ts: newest }; });
      return 0;
    }
    if (visible) return 0; // เปิดแอปอยู่ ให้ส่วนที่ 83 ดูแล (ไม่เลื่อน ts)
    if (!fresh.length) return 0;
    await a89_idbMerge('forumTs', function () { return { uid: session.uid, ts: newest }; });

    const myName = String(session.name || '').trim();
    const others = fresh.filter(function (t) {
      const mine = (t.authorId && String(t.authorId) === session.uid) ||
        (!t.authorId && myName && String(t.authorName || '') === myName);
      return !mine;
    }).sort(function (a, b) { return a.createdAt - b.createdAt; });
    if (!others.length) return 0;

    const en = String(session.lang || 'th').toLowerCase() === 'en';
    const last = others[others.length - 1];
    const who = String(last.authorName || (en ? 'Someone' : 'ผู้ใช้'));
    const topic = String(last.title || '').slice(0, 80);
    const extra = others.length > 1 ? (en ? ' (+' + (others.length - 1) + ' more)' : ' (และอีก ' + (others.length - 1) + ' กระทู้)') : '';
    await a89_show(
      en ? 'LifeFlow • New forum thread' : 'LifeFlow • กระทู้ถาม-ตอบใหม่',
      (en ? who + ' posted: ' + topic : who + ' ตั้งกระทู้: ' + topic) + extra,
      'a89-forum-' + last.id, {}
    );
    return 1;
  }

  /* ------------------------- ตัวรันหลัก (กันรันซ้อน) ------------------------- */
  let a89_running = null;
  async function a89_doCheck() {
    if (a89_perm() !== 'granted') return;
    const session = await a89_idbGet('session');
    if (!session || !session.userKey) return;
    const visible = await a89_hasVisibleClient();
    const notified = (await a89_idbGet('notifiedKeys')) || {};
    try { await a89_checkQueue(session, visible, notified); } catch (e) {}
    try { await a89_checkAdminAlerts(session, visible, notified); } catch (e) {}
    try { await a89_checkForum(session, visible); } catch (e) {}
  }
  function a89_check() {
    if (a89_running) return a89_running;
    a89_running = a89_doCheck().catch(function () {}).then(function () { a89_running = null; });
    return a89_running;
  }

  /* ------------------------- Event listeners (เพิ่มเฉพาะของเรา) ------------------------- */
  self.addEventListener('message', function (event) {
    const d = event.data || {};
    if (d.type === 'A89_PING') {
      try { if (event.source && event.source.postMessage) event.source.postMessage({ type: 'A89_PONG', v: 1 }); } catch (e) {}
      return;
    }
    if (d.type === 'A89_CHECK') {
      event.waitUntil(a89_check());
      return;
    }
    if (d.type === 'A89_TEST') {
      const delay = Math.max(0, Math.min(Number(d.delayMs) || 0, 25000));
      event.waitUntil(
        a89_sleep(delay).then(function () {
          return a89_show(
            String(d.title || 'LifeFlow • Test'),
            String(d.body || ''),
            String(d.tag || ('a89-test-' + Date.now())),
            { urgent: true }
          );
        }).catch(function () {})
      );
    }
  });

  self.addEventListener('periodicsync', function (event) {
    if (event.tag === A89_PERIODIC_TAG) event.waitUntil(a89_check());
  });
  self.addEventListener('sync', function (event) {
    if (event.tag === A89_PERIODIC_TAG) event.waitUntil(a89_check());
  });

  self.addEventListener('notificationclick', function (event) {
    const n = event.notification;
    if (!n || !n.data || n.data.a89 !== true) return; // ของส่วนอื่นปล่อยให้ handler เดิมจัดการ
    event.stopImmediatePropagation(); // กัน handler เดิมส่ง NOTIF_ACTION (-> acceptAlarmStart) ให้แจ้งเตือนของส่วนที่ 89
    try { n.close(); } catch (e) {}
    event.waitUntil(
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
        for (let i = 0; i < list.length; i++) {
          if ('focus' in list[i]) return list[i].focus();
        }
        if (self.clients.openWindow) return self.clients.openWindow('./index.html');
      }).catch(function () {})
    );
  });

  self.addEventListener('activate', function (event) {
    event.waitUntil(a89_check());
  });
})();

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
