'use strict';

const $ = (id) => document.getElementById(id);

// Ouverte depuis l'icône ou depuis le navigateur ?
const depuisIcone = navigator.standalone === true ||
  matchMedia('(display-mode: standalone)').matches;
$('ouverture').textContent = depuisIcone ? "l'icône" : 'le navigateur';

function afficherConnexion() {
  $('connexion').textContent = navigator.onLine ? 'active' : 'aucune';
}
addEventListener('online', () => { afficherConnexion(); verifier(); });
addEventListener('offline', afficherConnexion);
afficherConnexion();

// Petit compteur : il prouve que l'appareil garde bien les sauvegardes.
try {
  const n = Number(localStorage.getItem('mode-avion:ouvertures') || 0) + 1;
  localStorage.setItem('mode-avion:ouvertures', n);
  $('compteur').textContent = n;
} catch {
  $('compteur').textContent = 'sauvegarde impossible';
}
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persist().catch(() => {});
}

function afficherEtat(pret, texte, conseil) {
  $('etat').textContent = texte;
  $('etat').classList.toggle('pret', pret);
  $('conseil').textContent = conseil || '';
}

// Demande au service worker si tous les fichiers sont vraiment enregistrés.
function demander(sw) {
  return new Promise((ok, non) => {
    const canal = new MessageChannel();
    const delai = setTimeout(() => non(new Error('pas de réponse')), 15000);
    canal.port1.onmessage = (e) => { clearTimeout(delai); ok(e.data); };
    sw.postMessage({ type: 'ETAT' }, [canal.port2]);
  });
}

async function verifier() {
  const sw = navigator.serviceWorker && navigator.serviceWorker.controller;
  if (!sw) return;
  try {
    const { version, complet } = await demander(sw);
    $('version').textContent = version;
    if (!complet) {
      afficherEtat(false, 'Pas encore prêt hors ligne', "Garde l'appli ouverte avec internet, puis rouvre-la.");
    } else if (depuisIcone) {
      afficherEtat(true, 'Prêt hors ligne ✓');
    } else {
      afficherEtat(true, 'Prêt hors ligne dans ce navigateur ✓',
        "Sur téléphone, ajoute la page à l'écran d'accueil, puis ouvre l'icône une fois avec internet.");
    }
  } catch {
    afficherEtat(false, 'Vérification impossible', "Ferme l'appli et rouvre-la.");
  }
}

let majDemandee = false;
function proposerMaj(sw) {
  $('maj').hidden = false;
  $('maj-bouton').onclick = () => {
    majDemandee = true;
    sw.postMessage({ type: 'INSTALLER' });
  };
}

async function demarrer() {
  if (!('serviceWorker' in navigator)) {
    afficherEtat(false, 'Ce navigateur ne permet pas le hors ligne', 'Essaie avec Safari, hors navigation privée.');
    return;
  }
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (majDemandee) location.reload(); else verifier();
  });
  verifier();

  try {
    const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    if (reg.waiting && navigator.serviceWorker.controller) proposerMaj(reg.waiting);

    const suivre = (sw) => sw && sw.addEventListener('statechange', () => {
      if (sw.state === 'installed' && navigator.serviceWorker.controller) proposerMaj(sw);
      if (sw.state === 'redundant' && !navigator.serviceWorker.controller) {
        afficherEtat(false, "L'enregistrement a échoué", 'Vérifie ta connexion, puis recharge la page.');
      }
    });
    suivre(reg.installing);
    reg.addEventListener('updatefound', () => suivre(reg.installing));

    // Cherche une nouvelle version quand on revient dans l'appli.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && navigator.onLine) reg.update().catch(() => {});
    });
  } catch {
    if (!navigator.serviceWorker.controller) {
      afficherEtat(false, 'Pas encore prêt hors ligne', 'Vérifie ta connexion, puis recharge la page.');
    }
  }
}
demarrer();
