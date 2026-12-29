import { PAYS, CONTINENTS, REGIONS } from '../../donnees/pays.js';
import { aLOreille, simplifier, trouver, suitesPossibles } from '../../donnees/noms.js';
import { CADRES } from '../../donnees/carte.js';
import { lire, ecrire } from '../../commun/sauvegarde.js';
import { creerVue, cadreAutour } from './vue.js';

const ATTENTE = 900; // temps laissé pour finir « Nigeria » après « Niger »
const LOT_ERREURS = 20;
const $ = (id) => document.getElementById(id);
const pays = new Map(PAYS.map((p) => [p.code, p]));

const TERRAINS = new Map([['monde', { nom: 'Monde entier', codes: PAYS.map((p) => p.code) }]]);
for (const [id, nom] of Object.entries(CONTINENTS)) TERRAINS.set(id, { nom, codes: PAYS.filter((p) => p.continent === id).map((p) => p.code) });
for (const [id, r] of Object.entries(REGIONS)) {
  if (!TERRAINS.has(id)) TERRAINS.set(id, { nom: r.nom, codes: PAYS.filter((p) => p.region === id).map((p) => p.code) });
}

// parties : parties en cours ; records : par terrain ; erreurs : code → nombre de fois à retrouver
const sauvegarde = { parties: {}, records: {}, erreurs: {}, chrono: true, ...lire('carte', {}) };
let partie = null; // { id, codes, trouves, ms, sansChrono }
let cibles = new Set(); let trouves = new Set();
let finie = false; let enPause = false; let depuis = 0;
let dernier = null; let frappe = 0; let attente = 0; let effacer = 0; let cacher = 0;

const nomPartie = (id) => (id === 'erreurs' ? 'Mes erreurs' : TERRAINS.get(id).nom);
const score = (n, total) => `${n} / ${total}`;
function duree(ms) {
  const s = Math.floor(ms / 1000); const h = Math.floor(s / 3600);
  const deux = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${deux(Math.floor(s / 60) % 60)}:${deux(s % 60)}` : `${Math.floor(s / 60)}:${deux(s % 60)}`;
}

/* ---------- Sauvegarde ---------- */

const ecoule = () => partie.ms + (depuis ? performance.now() - depuis : 0);

function enregistrer() {
  if (partie && !finie) {
    sauvegarde.parties[partie.id] = { codes: partie.codes, trouves: [...trouves], ms: Math.round(ecoule()), sansChrono: partie.sansChrono, date: Date.now() };
  }
  if (!ecrire('carte', sauvegarde)) dire('Sauvegarde impossible sur cet appareil', 4000);
  const monde = sauvegarde.records.monde;
  const complets = [...TERRAINS.keys()].filter((id) => sauvegarde.records[id]?.n === TERRAINS.get(id).codes.length).length;
  const enCours = Object.entries(sauvegarde.parties).sort((a, b) => b[1].date - a[1].date)[0];
  ecrire('resume:carte', {
    record: [monde && `Monde ${score(monde.n, monde.total)}`, complets && `${complets} ${complets > 1 ? 'parties réussies' : 'partie réussie'} à 100 %`].filter(Boolean).join(' · '),
    enCours: enCours ? `${nomPartie(enCours[0])} ${score(enCours[1].trouves.length, enCours[1].codes.length)}` : '',
  });
}

/* ---------- Menu ---------- */

function tuile(id, titre, large) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'tuile' + (large ? ' large' : '');
  const total = TERRAINS.get(id).codes.length;
  const cours = sauvegarde.parties[id]; const record = sauvegarde.records[id];
  let detail = `${total} pays`;
  if (record) detail = `${record.n === record.total ? '✓ ' : ''}Record ${score(record.n, record.total)}${record.ms != null ? ` en ${duree(record.ms)}` : ''}`;
  if (cours) { detail = `En cours, ${score(cours.trouves.length, total)}`; b.classList.add('en-cours'); }
  const petit = document.createElement('small'); petit.textContent = detail;
  b.append(titre, petit);
  b.onclick = () => ouvrir(id);
  return b;
}

function afficherMenu() {
  if (partie) { arreterChrono(); enregistrer(); }
  partie = null; clearTimeout(attente); clearTimeout(effacer);
  document.body.classList.remove('en-jeu');
  $('jeu').hidden = true; $('menu').hidden = false;
  $('chrono-oui').checked = sauvegarde.chrono;
  const grille = (...enfants) => { const d = document.createElement('div'); d.className = 'grille'; d.append(...enfants); return d; };
  const titre = (t) => { const e = document.createElement('h2'); e.textContent = t; return e; };
  const morceaux = [];
  const nb = Object.keys(sauvegarde.erreurs).length; const cours = sauvegarde.parties.erreurs;
  if (nb || cours) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tuile large' + (cours ? ' en-cours' : '');
    const petit = document.createElement('small');
    petit.textContent = cours ? `En cours, ${score(cours.trouves.length, cours.codes.length)}`
      : `${nb} pays à retrouver${nb > LOT_ERREURS ? `, par ${LOT_ERREURS} à la fois` : ''}`;
    b.append('Rejouer mes erreurs', petit);
    b.onclick = () => (cours ? ouvrir('erreurs') : jouerErreurs(Object.keys(sauvegarde.erreurs)));
    morceaux.push(titre('À revoir'), grille(b));
  }
  morceaux.push(titre('Monde'), grille(tuile('monde', 'Monde entier', true)));
  for (const [id, nom] of Object.entries(CONTINENTS)) {
    const regions = Object.entries(REGIONS).filter(([, r]) => r.continent === id);
    morceaux.push(titre(nom), grille(tuile(id, regions.length > 1 ? 'Tout le continent' : nom, true),
      ...(regions.length > 1 ? regions.map(([r, { nom: n }]) => tuile(r, n)) : [])));
  }
  $('choix').replaceChildren(...morceaux);
  scrollTo(0, 0);
}

/* ---------- Partie ---------- */

const vue = creerVue($('carte'), {
  etat(code) {
    if (!partie || !cibles.has(code)) return 'hors';
    if (trouves.has(code)) return 'trouve';
    if (finie) return 'rate';
    return partie.id === 'erreurs' ? 'cible' : 'terre';
  },
  nom: (code) => pays.get(code).fr,
  toucher(code) {
    if (!code) return;
    if (code.startsWith('_')) dire(code.slice(1));
    else if (!cibles.has(code)) dire(partie.id === 'erreurs' && !finie ? 'Pas dans cette partie' : `${pays.get(code).fr}, hors de cette partie`);
    else if (finie || trouves.has(code)) dire(`${pays.get(code).fr}, capitale : ${pays.get(code).capitale}`, 4000);
    else dire('Pas encore trouvé');
  },
});

function jouerErreurs(codes) {
  // Les plus souvent ratés d'abord, au hasard entre ex æquo.
  const lot = codes.map((c) => [c, (sauvegarde.erreurs[c] || 1) + Math.random()]).sort((a, b) => b[1] - a[1]).slice(0, LOT_ERREURS).map(([c]) => c);
  delete sauvegarde.parties.erreurs;
  ouvrir('erreurs', lot);
}

function ouvrir(id, codes) {
  const reprise = sauvegarde.parties[id];
  partie = { id, codes: reprise?.codes || codes || TERRAINS.get(id).codes, ms: reprise?.ms || 0, sansChrono: reprise?.sansChrono || !sauvegarde.chrono };
  cibles = new Set(partie.codes); trouves = new Set(reprise?.trouves || []);
  finie = false; enPause = false; dernier = null;
  $('menu').hidden = true; $('jeu').hidden = false; $('fin').hidden = true; $('panneau').hidden = true;
  document.body.classList.add('en-jeu');
  $('champ').hidden = false; $('pause').textContent = 'Pause'; $('champ').value = '';
  $('chrono').hidden = !sauvegarde.chrono;
  ajuster();
  vue.cadrer(id === 'erreurs' ? cadreAutour(partie.codes) : CADRES[id], false);
  compter(); afficherChrono();
  $('champ').focus({ preventScroll: true });
  dire(id === 'erreurs' ? 'Trouve les pays en jaune' : nomPartie(id), 3000);
  depuis = performance.now();
  enregistrer();
}

function compter() { $('compteur').textContent = score(trouves.size, cibles.size); }
function afficherChrono() { $('chrono').textContent = duree(ecoule()); }
function arreterChrono() { if (depuis) { partie.ms = ecoule(); depuis = 0; } }

setInterval(() => {
  if (!partie || !depuis) return;
  afficherChrono();
  if (Math.floor(ecoule() / 1000) % 5 === 0) enregistrer();
}, 1000);

function dire(texte, ms = 2200) {
  $('message').textContent = texte;
  clearTimeout(cacher);
  cacher = setTimeout(() => { $('message').textContent = ''; }, ms);
}

const jouable = (p) => p && cibles.has(p.code) && !trouves.has(p.code);

function saisie(toutDeSuite) {
  clearTimeout(attente); clearTimeout(effacer);
  if (!partie || finie || enPause) return;
  const enchaine = performance.now() - frappe < 1200;
  frappe = performance.now();
  const texte = $('champ').value;
  if (!simplifier(texte)) return;
  let p = trouver(texte); let complet = texte;
  if (!jouable(p) && dernier) {
    // Suite d'un nom validé tôt : « Trinidad » puis « et Tobago », ou « Soudan » puis « du Sud ».
    const suite = trouver(dernier.texte + ' ' + texte);
    // Seulement si on tape sans s'arrêter : le É de « Érythrée » n'est pas la fin de « Egypte ».
    if (suite === dernier.pays && enchaine && aLOreille(dernier.texte + texte) !== aLOreille(dernier.texte)) { dernier.texte += ' ' + texte; $('champ').value = ''; return; }
    if (jouable(suite)) { p = suite; complet = dernier.texte + ' ' + texte; }
  }
  if (!p) {
    if (toutDeSuite) dire('Nom pas reconnu');
    return;
  }
  const enSuspens = suitesPossibles(complet).some(jouable);
  if (enSuspens && !toutDeSuite) { attente = setTimeout(() => valider(p, complet, true), ATTENTE); return; }
  valider(p, complet, enSuspens);
}

function valider(p, texte, enSuspens) {
  if (!jouable(p)) {
    dire(cibles.has(p.code) ? `Déjà trouvé : ${p.fr}` : `${p.fr} n'est pas dans cette partie`);
    const avant = $('champ').value;
    if (!enSuspens) effacer = setTimeout(() => { if ($('champ').value === avant) $('champ').value = ''; }, 1200);
    return;
  }
  trouves.add(p.code);
  dernier = { texte, pays: p };
  $('champ').value = '';
  if (sauvegarde.erreurs[p.code] && --sauvegarde.erreurs[p.code] <= 0) delete sauvegarde.erreurs[p.code];
  dire(`✓ ${p.fr}`); compter();
  if (trouves.size === cibles.size) terminer();
  else { vue.signaler(p.code); enregistrer(); }
}

$('champ').addEventListener('input', () => saisie(false));
$('champ').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.isComposing) return;
  e.preventDefault();
  if ($('champ').value.trim()) saisie(true); else $('champ').blur();
});
// Sur ordinateur, on peut taper sans cliquer d'abord dans le champ.
addEventListener('keydown', (e) => {
  if (partie && !finie && !enPause && e.key.length === 1 && !e.metaKey && !e.ctrlKey && document.activeElement !== $('champ')) $('champ').focus({ preventScroll: true });
});

function mettreEnPause() {
  if (!partie || finie || enPause) return;
  arreterChrono(); enPause = true; clearTimeout(attente);
  enregistrer();
  $('champ').blur();
  $('panneau-texte').textContent = `${nomPartie(partie.id)}, ${score(trouves.size, cibles.size)}. Ta partie est gardée, même si tu fermes l'appli.`;
  $('panneau').hidden = false;
  $('reprendre').focus({ preventScroll: true });
}

function reprendre() {
  enPause = false; $('panneau').hidden = true;
  depuis = performance.now();
  $('champ').focus({ preventScroll: true });
}

function terminer() {
  arreterChrono(); finie = true; enPause = false; clearTimeout(attente);
  $('panneau').hidden = true;
  delete sauvegarde.parties[partie.id];
  const n = trouves.size; const total = cibles.size;
  const rates = partie.codes.filter((c) => !trouves.has(c));
  // Une partie ouverte puis fermée sans rien trouver ne compte pas.
  if (n) for (const c of rates) sauvegarde.erreurs[c] = Math.min(4, (sauvegarde.erreurs[c] || 1) + 1);

  const ms = partie.sansChrono ? null : Math.round(partie.ms);
  const ancien = sauvegarde.records[partie.id];
  let commentaire = '';
  if (partie.id !== 'erreurs' && n) {
    const mieux = !ancien || n > ancien.n || (n === ancien.n && ms != null && (ancien.ms == null || ms < ancien.ms));
    if (mieux) {
      sauvegarde.records[partie.id] = { n, total, ms };
      commentaire = ancien ? `Nouveau record ! Avant : ${score(ancien.n, ancien.total)}${ancien.ms != null ? ` en ${duree(ancien.ms)}` : ''}.` : 'Premier record enregistré.';
    } else commentaire = `Ton record : ${score(ancien.n, ancien.total)}${ancien.ms != null ? ` en ${duree(ancien.ms)}` : ''}.`;
  } else if (partie.id === 'erreurs' && n) {
    commentaire = 'Un pays raté quitte tes erreurs quand tu l\'as assez retrouvé.';
  }
  enregistrer();

  $('champ').blur(); $('champ').hidden = true; $('pause').textContent = '← Menu';
  $('score').textContent = `${rates.length ? '' : 'Tout trouvé ! '}${score(n, total)}${ms != null ? ` en ${duree(ms)}` : ''}`;
  $('commentaire').textContent = commentaire;
  $('fin-erreurs').hidden = !rates.length || !n;
  $('fin-erreurs').textContent = `Rejouer mes erreurs (${rates.length > LOT_ERREURS ? `${LOT_ERREURS} sur ${rates.length}` : rates.length})`;
  $('fin-erreurs').onclick = () => jouerErreurs(rates);
  $('fin-rejouer').hidden = partie.id === 'erreurs';
  $('rates-titre').textContent = rates.length ? 'Pays manquants. Touche un nom pour le voir sur la carte.' : '';
  $('rates').replaceChildren(...rates.map((c) => {
    const li = document.createElement('li'); const b = document.createElement('button');
    b.type = 'button'; b.textContent = pays.get(c).fr;
    b.onclick = () => { vue.montrer(c); dire(`${pays.get(c).fr}, capitale : ${pays.get(c).capitale}`, 4000); };
    li.append(b); return li;
  }));
  if (rates.length) $('message').textContent = '';
  $('fin').hidden = false; $('fin').scrollTop = 0;
  vue.recadrer();
}

$('pause').onclick = () => (finie ? afficherMenu() : mettreEnPause());
$('reprendre').onclick = reprendre;
$('quitter').onclick = afficherMenu;
$('abandonner').onclick = terminer;
$('fin-rejouer').onclick = () => ouvrir(partie.id);
$('fin-menu').onclick = afficherMenu;
$('plus').onclick = () => vue.zoomer(1.7);
$('moins').onclick = () => vue.zoomer(1 / 1.7);
$('recadrer').onclick = () => vue.recadrer();
// Ces boutons ne doivent pas fermer le clavier.
for (const id of ['plus', 'moins', 'recadrer']) $(id).addEventListener('pointerdown', (e) => e.preventDefault());
for (const id of ['plus', 'moins', 'recadrer']) $(id).addEventListener('mousedown', (e) => e.preventDefault());
$('chrono-oui').onchange = (e) => { sauvegarde.chrono = e.target.checked; enregistrer(); };

function auHasard() {
  const ids = Object.keys(REGIONS);
  ouvrir(ids[Math.floor(Math.random() * ids.length)]);
}
$('hasard').onclick = auHasard;

document.addEventListener('visibilitychange', () => { if (document.hidden) mettreEnPause(); });
addEventListener('pagehide', mettreEnPause);

// L'écran de jeu occupe exactement la place laissée par le clavier.
const fenetre = window.visualViewport;
function ajuster() {
  if (!partie) return;
  if (scrollY) scrollTo(0, 0); // Safari fait parfois glisser la page sous le clavier
  const h = fenetre ? fenetre.height : innerHeight;
  $('jeu').style.height = `${h}px`;
  $('jeu').style.top = `${fenetre ? fenetre.offsetTop : 0}px`;
  $('jeu').classList.toggle('une-ligne', innerWidth >= 560);
}
fenetre?.addEventListener('resize', ajuster);
fenetre?.addEventListener('scroll', ajuster);
addEventListener('resize', ajuster);

afficherMenu();
if (location.hash === '#hasard') {
  history.replaceState(null, '', location.pathname);
  auHasard();
}
