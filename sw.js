// Monza Workspace iPhone – simpan tampilan aplikasi agar bisa dibuka tanpa internet.
// Naikkan VERSI setiap ada perubahan file agar iPhone mengambil versi baru.
const VERSI = 'monza-iphone-v18.0.0';
const FILES = ['./', 'index.html', 'iphone.js', 'scrypt.js', 'manifest.webmanifest', 'logo-red.png', 'icon-180.png', 'icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSI).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSI).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) { // font Manrope: simpan agar tetap tampil tanpa internet
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(x => { const c = x.clone(); caches.open(VERSI).then(k => k.put(e.request, c)); return x; })));
    return;
  }
  if (u.origin !== location.origin) return; // login & OneDrive tidak disimpan
  // halaman & skrip: coba internet dulu (agar versi baru cepat masuk), bila gagal pakai simpanan
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(VERSI).then(k => k.put(e.request, c)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./'))));
});
