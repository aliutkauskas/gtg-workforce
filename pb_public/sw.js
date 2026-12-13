// GTG Workforce service worker: keeps the app itself available offline.
// Data never goes through here; the page saves hours offline and sends them when back online.
const C = 'gtg-shell-v1';
const SHELL = ['/', '/manifest.json', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())) });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())) });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || u.pathname.startsWith('/_')) return;
  if (r.mode === 'navigate' || u.pathname === '/' || u.pathname === '/index.html') {
    // Newest page when online, the saved copy when not.
    e.respondWith(fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(C).then(c => c.put('/', cp)) } return res }).catch(() => caches.match('/')));
    return;
  }
  if (SHELL.indexOf(u.pathname) >= 0) e.respondWith(caches.match(r).then(m => m || fetch(r)));
});
