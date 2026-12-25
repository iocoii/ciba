// Solo per la versione aperta da un link: tiene i file dell'app, mai i dati e mai le risposte dei provider.
const NOME = 'ciba-__VERSIONE__';
const FILE = __FILE__;
self.addEventListener('install', e => {
  e.waitUntil(
    caches
      .open(NOME)
      .then(c => c.addAll(FILE))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', e => {
  e.waitUntil(
    caches
      .keys()
      .then(l => Promise.all(l.filter(n => n.startsWith('ciba-') && n !== NOME).map(n => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // La pagina si chiede prima alla rete, così gli aggiornamenti arrivano; il resto ha il nome che cambia da solo.
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => caches.match('./')));
  else e.respondWith(caches.match(e.request).then(r => r ?? fetch(e.request)));
});
