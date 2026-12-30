import { JEUX, CATEGORIES } from './jeux/liste.js';
import { lire, toutExporter, lireExport, toutImporter } from './commun/sauvegarde.js';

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

function afficherJeux() {
  const carte = (j) => {
    const { record, enCours } = lire('resume:' + j.id, {});
    const a = document.createElement('a'); a.href = j.dossier;
    const ligne = (balise, texte, classe = '') => {
      const e = document.createElement(balise); e.textContent = texte || ''; e.className = classe; return e;
    };
    a.append(ligne('strong', j.nom), ligne('span', j.texte), ligne('span', record && `Record : ${record}`, 'resume'),
      ligne('span', enCours && `En cours : ${enCours}`, 'resume'));
    return a;
  };
  $('jeux').replaceChildren(...CATEGORIES.map(({ id, nom }) => [nom, JEUX.filter((j) => j.categorie === id)]).filter(([, l]) => l.length).flatMap(([nom, liste]) => {
    const titre = document.createElement('h2'); titre.textContent = nom;
    const grille = document.createElement('div'); grille.className = 'jeux'; grille.append(...liste.map(carte));
    return [titre, grille];
  }));
}
afficherJeux();
// Le navigateur peut réafficher la page telle quelle au retour d'un jeu.
addEventListener('pageshow', afficherJeux);
$('surprise').onclick = () => { location.href = JEUX[Math.floor(Math.random() * JEUX.length)].dossier + '#hasard'; };

const direSauvegarde = (t) => { $('sauvegarde-etat').textContent = t; };
$('exporter').onclick = async () => {
  const nom = `mode-avion-${new Date().toISOString().slice(0, 10)}.json`;
  const fichier = new File([toutExporter()], nom, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [fichier] }) && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ files: [fichier] }); direSauvegarde('Copie prête.'); } catch (e) {
      if (e.name !== 'AbortError') direSauvegarde("La copie n'a pas pu être créée.");
    }
    return;
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(fichier); a.download = nom; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  direSauvegarde(`Copie enregistrée : ${nom}`);
};
$('importer').onclick = () => $('fichier').click();
$('fichier').onchange = async () => {
  const f = $('fichier').files[0]; $('fichier').value = ''; $('confirmer').hidden = true;
  if (!f) return;
  try {
    const donnees = lireExport(await f.text());
    direSauvegarde(`Copie trouvée : ${f.name}. Elle remplacera les records actuels de cet appareil.`);
    $('confirmer').hidden = false;
    $('confirmer').onclick = () => {
      $('confirmer').hidden = true;
      try { toutImporter(donnees); direSauvegarde('Copie remise en place.'); } catch { direSauvegarde("La copie n'a pas pu être remise en entier."); }
      afficherJeux();
    };
  } catch { direSauvegarde("Ce fichier n'est pas une copie de Mode avion."); }
};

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
const direMaj = (texte) => { $('chercher-etat').textContent = texte; };
// Le bandeau du bas : téléchargement en cours, échec, ou nouvelle version prête.
function annoncer(texte, bouton = '', action = null) {
  $('maj').hidden = false; $('maj-texte').textContent = texte;
  $('maj-bouton').hidden = !bouton; $('maj-bouton').textContent = bouton; $('maj-bouton').onclick = action;
}
function proposerMaj(sw) {
  direMaj('Une nouvelle version est prête : touche « Mettre à jour » en bas de l\'écran.');
  annoncer('Nouvelle version disponible', 'Mettre à jour', () => {
    majDemandee = true;
    sw.postMessage({ type: 'INSTALLER' });
  });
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

    const suivre = (sw) => {
      if (!sw) return;
      if (navigator.serviceWorker.controller && sw.state === 'installing') annoncer('Nouvelle version : téléchargement en cours…');
      sw.addEventListener('statechange', () => {
        if (sw.state === 'installed' && navigator.serviceWorker.controller) proposerMaj(sw);
        if (sw.state !== 'redundant' || majDemandee || reg.waiting || (reg.installing && reg.installing !== sw)) return;
        if (navigator.serviceWorker.controller) {
          annoncer('La nouvelle version n\'a pas pu être téléchargée.', 'Réessayer', () => { location.href = 'reparer/'; });
          direMaj('Le téléchargement a échoué. Vérifie ta connexion et réessaie.');
        } else afficherEtat(false, "L'enregistrement a échoué", 'Vérifie ta connexion, puis recharge la page.');
      });
    };
    suivre(reg.installing);
    reg.addEventListener('updatefound', () => suivre(reg.installing));

    // Cherche une nouvelle version quand on revient dans l'appli, puis de temps en temps si elle reste ouverte.
    const chercher = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) reg.update().catch(() => {});
    };
    document.addEventListener('visibilitychange', chercher);
    addEventListener('pageshow', (e) => { if (e.persisted) chercher(); });
    addEventListener('online', chercher);
    setInterval(chercher, 5 * 60 * 1000);

    $('chercher').onclick = async () => {
      if (!navigator.onLine) { direMaj('Il faut internet pour chercher une mise à jour.'); return; }
      direMaj('Je cherche…');
      try {
        await reg.update();
        const sw = reg.installing;
        if (reg.waiting) { proposerMaj(reg.waiting); return; }
        if (!sw) { direMaj('Tu as déjà la dernière version.'); return; }
        direMaj('Nouvelle version trouvée, téléchargement en cours…');
      } catch { direMaj('La recherche a échoué. Vérifie ta connexion et réessaie.'); }
    };
  } catch {
    if (!navigator.serviceWorker.controller) {
      afficherEtat(false, 'Pas encore prêt hors ligne', 'Vérifie ta connexion, puis recharge la page.');
    }
  }
}
demarrer();
