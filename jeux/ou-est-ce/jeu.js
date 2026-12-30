import { CONTINENTS, REGIONS } from '../../donnees/pays.js';
import { CADRES } from '../../donnees/carte.js';
import { lire, ecrire } from '../../commun/sauvegarde.js';
import { creerVue } from '../../commun/vue-carte.js';
import { TERRAINS, pays, score, duree } from '../../commun/terrains.js';

const ESSAIS = 2; // après deux erreurs, on montre le pays
const $ = (id) => document.getElementById(id);

// parties : parties en cours ; records : par terrain ; erreurs : code → nombre de fois à retrouver
const sauvegarde = { parties: {}, records: {}, erreurs: {}, chrono: false, ...lire('ou-est-ce', {}) };
// partie : id, demandes (pays demandés), tour, file (à demander dans ce tour, le premier est la question),
// bons et rates (dans ce tour), rates1 (ratés au premier tour, ce sont eux qui comptent), essais, ms, sansChrono
let partie = null;
let cibles = new Set();
let finie = false; let enPause = false; let depuis = 0;
let loupe = false; // vrai quand c'est le jeu qui a grossi la carte, pas la joueuse
let dernier = null;
let bloque = 0; // un toucher en trop, juste après une réponse, ne compte pas
let fausse = null; // dernier pays touché à tort : le toucher encore ne coûte pas un essai

const terrain = (id) => id.replace(/^erreurs:/, '');
const estErreurs = (id) => id.startsWith('erreurs:');
const nomPartie = (id) => TERRAINS.get(terrain(id)).nom + (estErreurs(id) ? ', à revoir' : '');
const nom = (code) => pays.get(code).fr;

function melanger(liste, pasEnPremier) {
  const m = [...liste];
  for (let i = m.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [m[i], m[j]] = [m[j], m[i]]; }
  if (m.length > 1 && m[0] === pasEnPremier) m.push(m.shift());
  return m;
}
const avancement = (p) => (p.tour > 1 ? `Tour ${p.tour}, encore ${p.file.length}` : score(p.demandes.length - p.file.length, p.demandes.length));

/* ---------- Sauvegarde ---------- */

const ecoule = () => partie.ms + (depuis ? performance.now() - depuis : 0);

function enregistrer() {
  if (partie && !finie) sauvegarde.parties[partie.id] = { ...partie, ms: Math.round(ecoule()), date: Date.now() };
  if (!ecrire('ou-est-ce', sauvegarde)) dire('Sauvegarde impossible sur cet appareil', 'faux');
  const regions = Object.keys(REGIONS).filter((id) => sauvegarde.records[id]?.n === TERRAINS.get(id).codes.length).length;
  const { monde } = sauvegarde.records;
  const enCours = Object.entries(sauvegarde.parties).sort((a, b) => b[1].date - a[1].date)[0];
  ecrire('resume:ou-est-ce', {
    record: [monde && `Monde ${score(monde.n, monde.total)}`, regions && `${regions} ${regions > 1 ? 'régions' : 'région'} sans faute sur ${Object.keys(REGIONS).length}`].filter(Boolean).join(' · '),
    enCours: enCours ? `${nomPartie(enCours[0])}, ${avancement(enCours[1])}` : '',
  });
}

/* ---------- Menu ---------- */

function tuile(titre, detail, action, classe = '') {
  const b = document.createElement('button'); b.type = 'button'; b.className = `tuile ${classe}`;
  const petit = document.createElement('small'); petit.textContent = detail;
  b.append(titre, petit); b.onclick = action;
  return b;
}

function tuileTerrain(id, titre, large) {
  const cours = sauvegarde.parties[id]; const record = sauvegarde.records[id];
  let detail = `${TERRAINS.get(id).codes.length} pays`;
  if (record) detail = `${record.n === record.total ? '✓ ' : ''}Record ${score(record.n, record.total)}${record.ms != null ? ` en ${duree(record.ms)}` : ''}`;
  if (cours) detail = `En cours, ${avancement(cours)}`;
  return tuile(titre, detail, () => ouvrir(id), `${large ? 'large' : ''} ${cours ? 'en-cours' : ''}`);
}

const erreursDe = (id) => TERRAINS.get(id).codes.filter((c) => sauvegarde.erreurs[c]);

function afficherMenu() {
  if (partie) { arreterChrono(); enregistrer(); }
  partie = null; vue.baliser(null);
  document.body.classList.remove('en-jeu');
  $('jeu').hidden = true; $('menu').hidden = false;
  $('chrono-oui').checked = sauvegarde.chrono;
  const grille = (...enfants) => { const d = document.createElement('div'); d.className = 'grille'; d.append(...enfants); return d; };
  const titre = (t) => { const e = document.createElement('h2'); e.textContent = t; return e; };
  const morceaux = [];
  // Les erreurs se rejouent région par région : sur la carte du monde, tout serait trop petit.
  const enCours = Object.keys(sauvegarde.parties).filter(estErreurs);
  const regions = Object.keys(REGIONS).filter((id) => erreursDe(id).length && !enCours.includes(`erreurs:${id}`))
    .sort((a, b) => erreursDe(b).length - erreursDe(a).length);
  if (enCours.length || regions.length) {
    morceaux.push(titre('Rejouer mes erreurs'), grille(
      ...enCours.map((id) => tuile(TERRAINS.get(terrain(id)).nom, `En cours, ${avancement(sauvegarde.parties[id])}`, () => ouvrir(id), 'en-cours')),
      ...regions.map((id) => tuile(REGIONS[id].nom, `${erreursDe(id).length} pays à revoir`, () => ouvrir(`erreurs:${id}`, erreursDe(id)))),
    ));
  }
  for (const [id, n] of Object.entries(CONTINENTS)) {
    const siennes = Object.entries(REGIONS).filter(([, r]) => r.continent === id);
    morceaux.push(titre(n), grille(...(siennes.length > 1 ? siennes.map(([r, x]) => tuileTerrain(r, x.nom)) : []),
      tuileTerrain(id, siennes.length > 1 ? 'Tout le continent' : n, true)));
  }
  morceaux.push(titre('Monde'), grille(tuileTerrain('monde', 'Monde entier', true)));
  $('choix').replaceChildren(...morceaux);
  scrollTo(0, 0);
}

/* ---------- Partie ---------- */

const vue = creerVue($('carte'), {
  precis: true,
  etat(code) {
    if (!partie || !cibles.has(code)) return 'hors';
    if (finie) {
      if (partie.rates1.includes(code)) return 'rate';
      return partie.demandes.includes(code) && !partie.jamais.has(code) ? 'trouve' : 'terre';
    }
    if (partie.bons.includes(code)) return 'trouve';
    if (partie.rates.includes(code)) return 'revoir';
    return code === partie.file[0] && partie.essais >= ESSAIS ? 'cible' : 'terre';
  },
  nom,
  toucher,
});

function ouvrir(id, codes) {
  const demandes = codes || TERRAINS.get(terrain(id)).codes;
  partie = sauvegarde.parties[id] ? { ...sauvegarde.parties[id] }
    : { id, demandes, tour: 1, file: melanger(demandes), bons: [], rates: [], rates1: [], essais: 0, ms: 0, sansChrono: !sauvegarde.chrono };
  if (!sauvegarde.chrono) partie.sansChrono = true;
  cibles = new Set(TERRAINS.get(terrain(id)).codes);
  finie = false; enPause = false; loupe = false; dernier = null; fausse = null;
  $('menu').hidden = true; $('jeu').hidden = false; $('fin').hidden = true; $('panneau').hidden = true; $('question').hidden = false;
  document.body.classList.add('en-jeu');
  $('chrono').hidden = !sauvegarde.chrono;
  vue.cadrer(CADRES[terrain(id)], false);
  dire(partie.essais >= ESSAIS ? 'Il est ici, touche-le' : 'Touche ce pays sur la carte');
  demander();
  depuis = performance.now(); afficherChrono();
  enregistrer();
}

function demander() {
  const code = partie.file[0];
  $('nom').textContent = nom(code);
  $('nom').classList.toggle('long', nom(code).length > 22);
  const total = partie.bons.length + partie.rates.length + partie.file.length;
  $('compteur').textContent = score(total - partie.file.length + 1, total);
  const montre = partie.essais >= ESSAIS;
  $('aide').hidden = montre;
  vue.baliser(montre ? code : null);
  // La carte ne bouge que si le jeu l'avait grossie ou si le pays montré est hors de l'écran.
  if (loupe || (montre && !vue.visible(code))) { loupe = false; vue.recadrer(); bloque = performance.now() + 600; }
  vue.redessiner();
}

function dire(texte, classe = '') { $('retour').textContent = texte; $('retour').className = classe; }

function toucher(t) {
  if (!partie) return;
  if (finie) {
    if (t.code && !t.code.startsWith('_')) { $('rates-titre').textContent = `${nom(t.code)}, capitale : ${pays.get(t.code).capitale}`; }
    return;
  }
  if (enPause || performance.now() < bloque) return;
  bloque = performance.now() + 400;
  const question = partie.file[0];
  if (partie.essais >= ESSAIS) {
    if (t.code === question || t.dessous === question || vue.distance(question, t.x, t.y) < 34) repondre(question);
    else dire('Touche le pays entouré');
    return;
  }
  if (t.serre) {
    loupe = true; vue.grossir(t); bloque = performance.now() + 600;
    dire('C\'est serré ici : touche encore, en plus grand');
    return;
  }
  // Un rond posé sur un grand pays (le Vatican sur l'Italie) ne doit pas gêner la réponse.
  if (t.code === question || t.dessous === question) { repondre(question); return; }
  if (!t.code) { bloque = 0; return; }
  if (t.code.startsWith('_')) { dire(`${t.code.slice(1)} : ne compte pas ici`); return; }
  if (!cibles.has(t.code)) { dire(`${nom(t.code)} : hors de cette partie`); return; }
  if (partie.bons.includes(t.code) || partie.rates.includes(t.code)) { dire(`Déjà fait : ${nom(t.code)}`); return; }
  if (t.code === fausse) return;
  fausse = t.code; partie.essais++;
  if (partie.essais >= ESSAIS) { dire(`Non, là c'est : ${nom(t.code)}. Touche le pays entouré.`, 'faux'); demander(); }
  else dire(`Non, là c'est : ${nom(t.code)}. Encore un essai.`, 'faux');
  enregistrer();
}

function repondre(code) {
  const { erreurs } = sauvegarde;
  const juste = partie.essais === 0;
  partie[juste ? 'bons' : 'rates'] = [...partie[juste ? 'bons' : 'rates'], code];
  // Seul le premier tour compte : ensuite, la réponse vient d'être montrée.
  if (partie.tour === 1) {
    if (!juste) { partie.rates1 = [...partie.rates1, code]; erreurs[code] = Math.min(4, (erreurs[code] || 1) + 1); }
    else if (erreurs[code] && --erreurs[code] <= 0) delete erreurs[code];
  }
  partie.file = partie.file.slice(1); partie.essais = 0; dernier = code; fausse = null;
  dire(juste ? `✓ ${nom(code)}` : `${nom(code)} reviendra au prochain tour`, juste ? 'bon' : '');
  if (!partie.file.length) {
    if (!partie.rates.length) { terminer(); return; }
    const n = partie.rates.length;
    partie.tour++; partie.file = melanger(partie.rates, dernier); partie.bons = []; partie.rates = [];
    dire(`Tour ${partie.tour} : ${n > 1 ? `on reprend les ${n} pays ratés` : 'on reprend le pays raté'}, carte effacée`, 'bon');
  }
  demander();
  if (juste) vue.signaler(code);
  enregistrer();
}

$('aide').onclick = () => {
  if (!partie || finie || enPause || partie.essais >= ESSAIS) return;
  partie.essais = ESSAIS;
  dire('Il est ici, touche-le'); demander(); enregistrer();
};

function afficherChrono() { $('chrono').textContent = duree(ecoule()); }
function arreterChrono() { if (depuis) { partie.ms = ecoule(); depuis = 0; } }
setInterval(() => { if (partie && depuis) afficherChrono(); }, 1000);

function mettreEnPause() {
  if (!partie || finie || enPause) return;
  arreterChrono(); enPause = true; enregistrer();
  $('panneau-texte').textContent = `${nomPartie(partie.id)}, ${avancement(partie)}. Ta partie est gardée, même si tu fermes l'appli.`;
  $('panneau').hidden = false;
  $('reprendre').focus({ preventScroll: true });
}

function terminer() {
  arreterChrono(); finie = true; enPause = false; vue.baliser(null);
  $('panneau').hidden = true; $('question').hidden = true;
  delete sauvegarde.parties[partie.id];
  const complet = partie.tour > 1 || !partie.file.length;
  partie.jamais = new Set(partie.tour === 1 ? partie.file : []);
  const total = partie.demandes.length; const vus = total - partie.jamais.size;
  const rates = partie.rates1; const n = vus - rates.length;
  const ms = partie.sansChrono ? null : Math.round(partie.ms);
  let commentaire = '';
  if (!complet) commentaire = `Partie arrêtée après ${vus} pays sur ${total} : elle ne compte pas pour ton record.`;
  else if (estErreurs(partie.id)) commentaire = 'Un pays quitte tes erreurs quand tu l\'as assez retrouvé du premier coup.';
  else {
    const ancien = sauvegarde.records[partie.id];
    const avant = ancien && `${score(ancien.n, ancien.total)}${ancien.ms != null ? ` en ${duree(ancien.ms)}` : ''}`;
    if (!ancien || n > ancien.n || (n === ancien.n && ms != null && (ancien.ms == null || ms < ancien.ms))) {
      sauvegarde.records[partie.id] = { n, total, ms };
      commentaire = ancien ? `Nouveau record ! Avant : ${avant}.` : 'Premier record enregistré.';
    } else commentaire = `Ton record : ${avant}.`;
  }
  enregistrer();
  $('score').textContent = `${complet && !rates.length ? 'Sans faute ! ' : ''}${score(n, complet ? total : vus)} du premier coup${ms != null && complet ? `, en ${duree(ms)}` : ''}`;
  $('commentaire').textContent = commentaire;
  $('fin-erreurs').hidden = !rates.length;
  $('fin-erreurs').textContent = `Rejouer mes erreurs (${rates.length})`;
  $('fin-erreurs').onclick = () => {
    const id = `erreurs:${terrain(partie.id)}`;
    delete sauvegarde.parties[id]; ouvrir(id, rates);
  };
  $('rates-titre').textContent = rates.length ? 'À revoir. Touche un nom pour le voir sur la carte.' : 'Touche un pays pour voir sa capitale.';
  $('rates').replaceChildren(...rates.map((c) => {
    const li = document.createElement('li'); const b = document.createElement('button');
    b.type = 'button'; b.textContent = nom(c); b.onclick = () => vue.montrer(c);
    li.append(b); return li;
  }));
  $('fin').hidden = false; $('fin').scrollTop = 0;
  bloque = performance.now() + 500;
  vue.recadrer();
}

// L'écran de fin apparaît sous le doigt : un toucher en trop ne doit pas lancer une partie.
$('fin').addEventListener('click', (e) => { if (performance.now() < bloque) e.stopPropagation(); }, true);
$('pause').onclick = mettreEnPause;
$('reprendre').onclick = () => { enPause = false; $('panneau').hidden = true; depuis = performance.now(); };
$('quitter').onclick = afficherMenu;
$('abandonner').onclick = () => {
  if (partie.tour === 1 && !partie.bons.length && !partie.rates.length) { delete sauvegarde.parties[partie.id]; partie = null; enregistrer(); afficherMenu(); } else terminer();
};
$('fin-rejouer').onclick = () => ouvrir(partie.id, partie.demandes);
$('fin-menu').onclick = afficherMenu;
$('plus').onclick = () => { loupe = false; vue.zoomer(1.7); };
$('moins').onclick = () => { loupe = false; vue.zoomer(1 / 1.7); };
$('recadrer').onclick = () => { loupe = false; vue.recadrer(); };
$('chrono-oui').onchange = (e) => { sauvegarde.chrono = e.target.checked; enregistrer(); };

function auHasard() {
  const ids = Object.keys(REGIONS);
  ouvrir(ids[Math.floor(Math.random() * ids.length)]);
}
$('hasard').onclick = auHasard;
document.addEventListener('visibilitychange', () => { if (document.hidden) mettreEnPause(); });
addEventListener('pagehide', mettreEnPause);

afficherMenu();
if (location.hash === '#hasard') {
  history.replaceState(null, '', location.pathname);
  auHasard();
}
