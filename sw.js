// L'app s'ouvre toujours depuis la copie du téléphone, même sans réseau. Une nouvelle version est
// téléchargée en entier avant de remplacer l'ancienne : jamais un mélange des deux.
const VERSION = 'b7360ceed56f'; // remplacé par outils/publier.mjs à chaque publication
const CACHE = `anglais-app-${VERSION}`;
const SONS = 'anglais-sons';
const ANCIEN = 'anglais-v2'; // première organisation, qui passait d'abord par le réseau
const EST_SON = /\/data\/sons-[0-9a-f]{16}\.bin$/;
const BASE = [
  './', 'index.html', 'app.css', 'manifest.webmanifest',
  'js/app.js', 'js/audio.js', 'js/correction.js', 'js/progression.js', 'js/coffre.js', 'js/sauvegarde.js', 'js/suivi.js', 'js/ateliers.js', 'js/cours.js', 'js/textes.js',
  'js/jeux.js', 'js/logique.js', 'js/scenes.js',
  'icons/icone-180.png', 'icons/icone-192.png',
];
const DONNEES = ['data/programme.json']; // rempli par outils/publier.mjs

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    // « ?v= » évite de recevoir une ancienne copie gardée par l'hébergeur.
    const telecharger = async (u, essais = 4) => {
      try {
        const r = await fetch(`${u}?v=${VERSION}`, { cache: 'no-cache' });
        if (!r.ok) throw new Error(u);
        return [u, new Response(await r.blob(), { headers: r.headers })]; // blob : le fichier est arrivé en entier
      } catch (err) {
        if (essais <= 1) throw err;
        await new Promise((ok) => setTimeout(ok, 1500));
        return telecharger(u, essais - 1);
      }
    };
    const fichiers = await Promise.all([...BASE, ...DONNEES].map((u) => telecharger(u)));
    const c = await caches.open(CACHE);
    await Promise.all(fichiers.map(([u, r]) => c.put(u, r)));
    if (await caches.has(ANCIEN)) self.skipWaiting();
  })());
});

self.addEventListener('message', (e) => { if (e.data === 'activer') self.skipWaiting(); });

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    if (await caches.has(ANCIEN)) { // garde les sons déjà téléchargés
      const [avant, sons] = [await caches.open(ANCIEN), await caches.open(SONS)];
      for (const q of await avant.keys()) if (EST_SON.test(q.url)) await sons.put(q, await avant.match(q));
    }
    for (const k of await caches.keys()) if (k.startsWith('anglais-') && k !== CACHE && k !== SONS) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const son = EST_SON.test(e.request.url);
    const c = await caches.open(son ? SONS : CACHE);
    const copie = await c.match(e.request, { ignoreSearch: true });
    if (copie) return copie;
    const r = await fetch(e.request);
    if (son && r.ok) e.waitUntil(c.put(e.request, r.clone()).catch(() => {}));
    return r;
  })());
});
