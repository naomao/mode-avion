'use strict';

// À CHANGER à chaque mise en ligne : c'est ce qui déclenche
// le message « Nouvelle version disponible ».
const VERSION = '0.5.1';

// Tous les fichiers à garder dans l'appareil.
const FICHIERS = [
  './',
  'style.css',
  'app.js',
  'manifest.webmanifest',
  'icon-180.png',
  'icon-192.png',
  'icon-512.png',
  'commun/sauvegarde.js',
  'commun/terrains.js',
  'commun/vue-carte.js',
  'commun/carte.css',
  'commun/drapeaux.js',
  'donnees/pays.js',
  'donnees/noms.js',
  'donnees/carte.js',
  'donnees/drapeaux.js',
  'jeux/liste.js',
  'jeux/carte/',
  'jeux/carte/jeu.js',
  'jeux/ou-est-ce/',
  'jeux/ou-est-ce/style.css',
  'jeux/ou-est-ce/jeu.js',
  'jeux/capitales/',
  'jeux/capitales/style.css',
  'jeux/capitales/groupes.js',
  'jeux/capitales/jeu.js',
  'jeux/drapeaux/',
  'jeux/drapeaux/style.css',
  'jeux/drapeaux/questions.js',
  'jeux/drapeaux/jumeaux.js',
  'jeux/drapeaux/jeu.js',
];

const PREFIXE = 'mode-avion-';
const CACHE = PREFIXE + VERSION;

async function enregistrer(fichiers) {
  const cache = await caches.open(CACHE);
  // « reload » : prendre la vraie dernière version, pas une ancienne copie.
  await cache.addAll(fichiers.map((f) => new Request(f, { cache: 'reload' })));
}

async function manquants() {
  const cache = await caches.open(CACHE);
  const trouves = await Promise.all(FICHIERS.map((f) => cache.match(f)));
  return FICHIERS.filter((_, i) => !trouves[i]);
}

self.addEventListener('install', (e) => e.waitUntil(enregistrer(FICHIERS)));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const nom of await caches.keys()) {
    if (nom.startsWith(PREFIXE) && nom !== CACHE) await caches.delete(nom);
  }
  await self.clients.claim();
})()));

self.addEventListener('message', (e) => {
  if (e.data.type === 'INSTALLER') self.skipWaiting();
  if (e.data.type === 'ETAT') {
    e.waitUntil((async () => {
      let reste = await manquants();
      if (reste.length) {
        // Le système a effacé des fichiers : on tente de les reprendre.
        await enregistrer(reste).catch(() => {});
        reste = await manquants();
      }
      e.ports[0].postMessage({ version: VERSION, complet: reste.length === 0 });
    })());
  }
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const copie = await cache.match(request, { ignoreSearch: true });
    if (copie) return copie;
    // Page absente de cette version (jeu plus récent, par exemple) : on renvoie
    // à l'accueil, qui propose la mise à jour.
    const accueil = self.registration.scope;
    if (request.mode === 'navigate' && request.url !== accueil) return Response.redirect(accueil);
    return fetch(request);
  })());
});
