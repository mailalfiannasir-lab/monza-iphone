// Monza Workspace iPhone – dipensiunkan (W6). Service worker ini hanya membersihkan simpanan tampilan lama lalu melepas diri.
// Data & antrean di iPhone (localStorage) tidak disentuh.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('monza-iphone-')).map(k => caches.delete(k)))).then(() => self.registration.unregister()).then(() => self.clients.claim()).catch(() => {})); });
