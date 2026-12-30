// Réseau d'abord, copie locale si pas de connexion : l'app reste à jour et marche hors ligne.
const CACHE = 'anglais-v2';
const BASE = [
  './', 'index.html', 'app.css', 'manifest.webmanifest',
  'js/app.js', 'js/audio.js', 'js/correction.js', 'js/progression.js', 'js/coffre.js', 'js/sauvegarde.js', 'js/suivi.js', 'js/ateliers.js', 'js/textes.js',
  'js/jeux.js', 'js/logique.js', 'js/scenes.js',
  'icons/icone-180.png', 'icons/icone-192.png',
];
const DONNEES = ['data/programme.json']; // rempli par outils/publier.mjs

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll([...BASE, ...DONNEES].map((u) => new Request(u, { cache: 'no-cache' })));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('anglais-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    // Un paquet de sons ne change jamais sous le même nom : inutile de le retélécharger.
    if (/\/data\/sons-[0-9a-f]{16}\.bin$/.test(e.request.url)) {
      const copie = await c.match(e.request);
      if (copie) return copie;
    }
    try {
      const r = await fetch(e.request.url, { cache: 'no-cache' });
      if (r.ok) c.put(e.request, r.clone());
      return r;
    } catch {
      return (await c.match(e.request, { ignoreSearch: true })) || Response.error();
    }
  })());
});
