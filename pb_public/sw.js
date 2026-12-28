// GTG Workforce service worker: keeps the app itself available offline, and shows phone reminders.
// Data never goes through here; the page saves hours and ticks offline and sends them when back online.
const C = 'gtg-shell-v2';
const SHELL = ['/', '/manifest.json', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())) });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())) });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || u.pathname.startsWith('/_') || u.pathname.startsWith('/apply') || u.pathname.startsWith('/register')) return;
  if (r.mode === 'navigate' || u.pathname === '/' || u.pathname === '/index.html') {
    // Newest page when online, the saved copy when not.
    e.respondWith(fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(C).then(c => c.put('/', cp)) } return res }).catch(() => caches.match('/')));
    return;
  }
  if (SHELL.indexOf(u.pathname) >= 0) e.respondWith(caches.match(r).then(m => m || fetch(r)));
});

// ----- reminders -----
// A wake-up from the push service carries no text. The text waits on our own server; this device fetches it with its
// own pull key, which the page stored in IndexedDB (gtg / kv / push) when reminders were turned on.
function pullKey() {
  return new Promise(res => {
    try {
      const o = indexedDB.open('gtg', 1);
      o.onupgradeneeded = () => o.result.createObjectStore('kv');
      o.onsuccess = () => { try { const g = o.result.transaction('kv').objectStore('kv').get('push'); g.onsuccess = () => res(g.result || null); g.onerror = () => res(null) } catch (_) { res(null) } };
      o.onerror = () => res(null);
    } catch (_) { res(null) }
  });
}
async function remind() {
  let items = [];
  try {
    const k = await pullKey();
    if (k && k.id) {
      const r = await fetch('/api/gtg/push/pull', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: k.id, k: k.pull }), cache: 'no-store' });
      if (r.ok) items = (await r.json()).items || [];
    }
  } catch (_) { }
  if (!items.length) items = [{ title: 'GTG', body: 'You have a new reminder. Open the app to see it.', url: '#', tag: 'gtg' }];
  await Promise.all(items.map(x => self.registration.showNotification(x.title || 'GTG', {
    body: x.body || '', tag: x.tag || 'gtg', renotify: !x.again, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', data: { url: x.url || '#' },
  })));
}
self.addEventListener('push', e => { e.waitUntil(remind()) });
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const h = (e.notification.data && e.notification.data.url) || '#', to = new URL('/' + (h === '#' ? '' : h), location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(L => {
    const w = L.find(c => new URL(c.url).origin === location.origin);
    if (w) return w.focus().then(c => { if (h !== '#' && c && 'navigate' in c) return c.navigate(to) }).catch(() => { });
    return self.clients.openWindow(to);
  }));
});
