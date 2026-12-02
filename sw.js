/* আগে internet থেকে নেবে, না পেলে cache থেকে + ব্যাকগ্রাউন্ড Web Push */
const CACHE = 'vira-map-v22';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request)));
});
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data ? e.data.text() : '' }; }
  const role = d.role === 'admin' ? 'admin' : 'rider';
  const title = d.title || (role === 'admin' ? '🔔 নতুন বুকিং এসেছে!' : '🔔 নতুন রাইড এসেছে!');
  const body = d.body || 'বিস্তারিত দেখতে অ্যাপ খুলুন';
  const icon = role === 'admin' ? 'icon-admin-192.png' : 'icon-rider-192.png';
  const targetUrl = d.url || (role === 'admin' ? './admin.html' : './rider.html');
  e.waitUntil(self.registration.showNotification(title, {
    body, icon, badge: icon,
    tag: d.tag || ('vira-' + role),
    renotify: true,
    requireInteraction: true,
    vibrate: [400, 150, 400, 150, 600],
    data: { url: targetUrl }
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const target = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const abs = new URL(target, self.location.href).href;
    for (const c of list) {
      if (c.url.split('#')[0] === abs.split('#')[0] && 'focus' in c) return c.focus();
    }
    if (list.length && 'focus' in list[0]) return list[0].focus();
    return self.clients.openWindow(target);
  }));
});
