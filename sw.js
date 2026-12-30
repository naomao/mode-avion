'use strict';

// À CHANGER à chaque mise en ligne : c'est ce qui déclenche
// le message « Nouvelle version disponible ».
const VERSION = '0.14.0';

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
  'commun/temps.js',
  'commun/terrains.js',
  'commun/vue-carte.js',
  'commun/carte.css',
  'commun/drapeaux.js',
  'donnees/pays.js',
  'donnees/noms.js',
  'donnees/carte.js',
  'donnees/drapeaux.js',
  'donnees/silhouettes.js',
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
  'jeux/silhouettes/',
  'jeux/silhouettes/style.css',
  'jeux/silhouettes/dessins.js',
  'jeux/silhouettes/jeu.js',
  'jeux/perle-rare/',
  'jeux/perle-rare/style.css',
  'jeux/perle-rare/questions.js',
  'jeux/perle-rare/jeu.js',
  'jeux/familles/',
  'jeux/familles/style.css',
  'jeux/familles/grilles.js',
  'jeux/familles/jeu.js',
  'jeux/mot-mystere/',
  'jeux/mot-mystere/style.css',
  'jeux/mot-mystere/mots.js',
  'jeux/mot-mystere/jeu.js',
  'jeux/sudoku/',
  'jeux/sudoku/style.css',
  'jeux/sudoku/moteur.js',
  'jeux/sudoku/jeu.js',
  'jeux/sudoku/theorie/',
  'jeux/sudoku/theorie/style.css',
  'jeux/sudoku/theorie/lecons.js',
  'jeux/sudoku/theorie/exercices.js',
  'jeux/sudoku/theorie/theorie.js',
];

const PREFIXE = 'mode-avion-';
const CACHE = PREFIXE + VERSION;

async function enregistrer(fichiers) {
  const cache = await caches.open(CACHE);
  const reste = [...fichiers];
  // Six à la fois. Un fichier qui bloque est abandonné puis redemandé : sans ça, la mise à jour attend sans rien dire.
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (reste.length) { const f = reste.shift(); await cache.put(f, await telecharger(f)); }
  }));
}

async function telecharger(fichier) {
  for (let essai = 1; ; essai++) {
    const arret = new AbortController(); const delai = setTimeout(() => arret.abort(), 30000);
    try {
      // « reload » : prendre la vraie dernière version, pas une ancienne copie.
      const reponse = await fetch(fichier, { cache: 'reload', signal: arret.signal });
      if (!reponse.ok) throw new Error(`${fichier} : ${reponse.status}`);
      const contenu = await reponse.blob();
      return new Response(contenu, { headers: { 'content-type': reponse.headers.get('content-type') } });
    } catch (e) {
      if (essai === 3) throw e;
    } finally { clearTimeout(delai); }
  }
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
    if (request.url.startsWith(`${accueil}reparer/`)) return fetch(request);
    if (request.mode === 'navigate' && request.url !== accueil) return Response.redirect(accueil);
    return fetch(request);
  })());
});
