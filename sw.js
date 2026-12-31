/* كروتي — Service Worker: الشبكة أولًا، والكاش عند انقطاع النت. لا يتدخل في طلبات Supabase. */
const CACHE = 'korooti-v1';
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE)
  .then(c => Promise.all(['./', 'config.js', 'assets/icon-192.png'].map(u => c.add(u).catch(() => {}))))
  .then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(k => Promise.all(k.filter(n => n !== CACHE).map(n => caches.delete(n))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(fetch(r).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(r, copy)); }
    return res;
  }).catch(async () => (await caches.match(r, { ignoreSearch: true })) || (r.mode === 'navigate' && await caches.match('./')) || Response.error()));
});
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data.json(); } catch (x) {}
  e.waitUntil(self.registration.showNotification(d.title || 'كروتي', {
    body: d.body || '', icon: 'assets/icon-192.png', dir: 'rtl', lang: 'ar', data: { url: d.url || './' }
  }).then(async () => {
    const n = (await self.registration.getNotifications()).length;
    if (navigator.setAppBadge) await navigator.setAppBadge(n).catch(() => {});
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data.url, self.registration.scope).href;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async list => {
    const same = list.find(c => c.url === url) || list.find(c => c.url.startsWith(self.registration.scope) && !c.url.includes('#'));
    if (!same) return clients.openWindow(url);
    await same.focus();
    if (same.url !== url && same.navigate) await same.navigate(url).catch(() => {});
  }));
});
