// Deixa o Prumo abrir sem internet com a última versão baixada.
// Sempre tenta a rede primeiro, para cada atualização publicada chegar na hora; o cache só entra quando não há conexão.
// Não guarda dados: o cofre continua no armazenamento do navegador (ou na nuvem), sempre cifrado.
const CACHE = 'prumo-arquivos-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  e.respondWith(fetch(r, { cache: 'no-cache' }).then(res => {
    if (res.ok && res.type === 'basic') { const c = res.clone(); e.waitUntil(caches.open(CACHE).then(k => k.put(r, c))); }
    return res;
  }).catch(() => caches.match(r, { ignoreSearch: true }).then(m => m || Response.error())));
});
