import { CONTINENTS, REGIONS } from '../../donnees/pays.js';
import { lire, ecrire } from '../../commun/sauvegarde.js';
import { TERRAINS, pays, score, duree } from '../../commun/terrains.js';
import { simplifier, chercherPays, chercherCapitale } from '../../donnees/noms.js';
import { GROUPES, NOTES } from './groupes.js';

const ECART = 3; // une réponse ratée revient après trois autres questions
const MAX_ERREURS = 15;
const $ = (id) => document.getElementById(id);

// parties, records, erreurs : comme dans « Où est-ce ? ». appris : « région:numéro » → true
const sauvegarde = { parties: {}, records: {}, erreurs: {}, appris: {}, taper: false, chrono: false, ...lire('capitales', {}) };
// Au clavier, l'identifiant de la partie et du record finit par « :taper ».
// partie : id, taper, etape ('voir', 'relier', 'quiz'), codes, file (questions à poser, la première est en cours),
// total, vues (questions déjà posées une fois), rates (ratées la première fois), choix (réponses proposées),
// relies (pays déjà associés), ordre (capitales mélangées), ms, sansChrono
// Une question : « c:MA » demande la capitale du Maroc, « p:MA » demande le pays de Rabat.
let partie = null;
let finie = false; let enPause = false; let depuis = 0;
let attente = 0; let repondu = false; let pris = null; let region = null;

// Un toucher en trop, juste après une réponse ou un changement d'écran, ne doit rien valider.
let bloque = 0;
const bloquer = (ms) => { bloque = performance.now() + ms; };
$('jeu').addEventListener('click', (e) => {
  if (performance.now() < bloque && !e.target.closest('#pause, #panneau')) { e.stopPropagation(); e.preventDefault(); }
}, true);

const nom = (code) => pays.get(code).fr;
const capitale = (code) => pays.get(code).capitale;
const groupe = (id) => { const [, r, i] = id.split(':'); return { r, i: Number(i), codes: GROUPES[r][i] }; };
const estGroupe = (id) => id.startsWith('groupe:');
const nomGroupe = (r, i) => (GROUPES[r].length > 1 ? `${REGIONS[r].nom}, groupe ${i + 1}` : REGIONS[r].nom);
const avecMode = (id, taper) => (taper ? `${id}:taper` : id);
const auClavier = (id) => id.endsWith(':taper');
const terrain = (id) => id.replace(/:taper$/, '');
const nomPartie = (id) => {
  if (id === 'erreurs') return 'Mes erreurs';
  const g = estGroupe(id) && groupe(id);
  return `${g ? nomGroupe(g.r, g.i) : `Test, ${TERRAINS.get(terrain(id)).nom}`}${auClavier(id) ? ', au clavier' : ''}`;
};
const cles = Object.entries(GROUPES).flatMap(([r, gs]) => gs.map((_, i) => `${r}:${i}`));
const apprisDans = (r) => GROUPES[r].filter((_, i) => sauvegarde.appris[`${r}:${i}`]).length;

function melanger(liste) {
  const m = [...liste];
  for (let i = m.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [m[i], m[j]] = [m[j], m[i]]; }
  return m;
}
const avancement = (p) => (p.etape === 'quiz' ? score(p.total - p.file.length, p.total) : 'au début');

// Deux pays qui revendiquent la même ville ne sont jamais proposés ensemble.
const simple = (s) => s.normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase();
const accepte = (a, b) => [a.capitale, ...a.capitalesAcceptees].map(simple).includes(simple(b.capitale));
const ambigu = (a, b) => accepte(pays.get(a), pays.get(b)) || accepte(pays.get(b), pays.get(a));

/* ---------- Sauvegarde ---------- */

const ecoule = () => partie.ms + (depuis ? performance.now() - depuis : 0);

function enregistrer() {
  if (partie && !finie) sauvegarde.parties[partie.id] = { ...partie, ms: Math.round(ecoule()), date: Date.now() };
  if (!ecrire('capitales', sauvegarde)) $('retour').textContent = 'Sauvegarde impossible sur cet appareil';
  const n = cles.filter((c) => sauvegarde.appris[c]).length;
  const sansFaute = Object.keys(REGIONS).filter((r) => [false, true].some((t) => sauvegarde.records[avecMode(r, t)]?.n === TERRAINS.get(r).codes.length)).length;
  const { monde, 'monde:taper': mondeTape } = sauvegarde.records;
  const enCours = Object.values(sauvegarde.parties).sort((a, b) => b.date - a.date)[0];
  ecrire('resume:capitales', {
    record: [mondeTape && `Monde au clavier ${score(mondeTape.n, mondeTape.total)}`, monde && `Monde ${score(monde.n, monde.total)}`,
      sansFaute && `${sansFaute} ${sansFaute > 1 ? 'régions' : 'région'} sans faute sur ${Object.keys(REGIONS).length}`,
      n && `${n} ${n > 1 ? 'groupes appris' : 'groupe appris'} sur ${cles.length}`].filter(Boolean).join(' · '),
    enCours: enCours ? `${nomPartie(enCours.id)}, ${avancement(enCours)}` : '',
  });
}

/* ---------- Menus ---------- */

function tuile(titre, detail, action, classe = '') {
  const b = document.createElement('button'); b.type = 'button'; b.className = `tuile ${classe}`;
  const petit = document.createElement('small'); petit.textContent = detail;
  b.append(titre, petit); b.onclick = action;
  return b;
}
const grille = (...enfants) => { const d = document.createElement('div'); d.className = 'grille'; d.append(...enfants); return d; };
const titre = (t) => { const e = document.createElement('h2'); e.textContent = t; return e; };
const direRecord = (r) => `${r.n === r.total ? '✓ ' : ''}Record ${score(r.n, r.total)}${r.ms != null ? ` en ${duree(r.ms)}` : ''}`;

function reglerReponse(id, rafraichir) {
  $(id).replaceChildren(...[[false, 'Je touche'], [true, 'Je tape']].map(([valeur, texte], i) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = texte;
    b.setAttribute('aria-pressed', String(valeur === sauvegarde.taper));
    b.onclick = () => {
      const y = scrollY; sauvegarde.taper = valeur; enregistrer(); rafraichir();
      scrollTo(0, y); $(id).children[i].focus({ preventScroll: true });
    };
    return b;
  }));
}

function tuileTest(ou, texte) {
  const id = avecMode(ou, sauvegarde.taper);
  const cours = sauvegarde.parties[id]; const record = sauvegarde.records[id];
  let detail = `${TERRAINS.get(ou).codes.length} capitales`;
  if (record) detail = direRecord(record);
  if (cours) detail = `En cours, ${avancement(cours)}`;
  return tuile(texte, detail, () => tester(ou), `large ${cours ? 'en-cours' : ''}`);
}

function paires(liste, codes, avecNotes) {
  liste.replaceChildren(...codes.map((c) => {
    const li = document.createElement('li');
    const p = document.createElement('span'); p.textContent = nom(c);
    const v = document.createElement('strong'); v.textContent = capitale(c);
    li.append(p, v);
    if (avecNotes && NOTES[c]) { const n = document.createElement('small'); n.textContent = NOTES[c]; li.append(n); }
    return li;
  }));
}

function montrer(ecran) {
  for (const id of ['menu', 'region', 'jeu']) $(id).hidden = id !== ecran;
  document.body.classList.toggle('en-jeu', ecran === 'jeu');
  if (ecran !== 'jeu') scrollTo(0, 0);
}

function quitterPartie() {
  if (partie) { arreter(); enregistrer(); }
  partie = null;
}

// Le prochain groupe à apprendre : d'abord dans la région donnée, sinon dans une région commencée.
function prochain(r) {
  const libre = (x) => { const i = GROUPES[x].findIndex((_, j) => !sauvegarde.appris[`${x}:${j}`]); return i < 0 ? null : { r: x, i }; };
  if (r) return libre(r);
  return Object.keys(GROUPES).filter((x) => apprisDans(x)).map(libre).find(Boolean) || null;
}

function afficherMenu() {
  quitterPartie(); region = null;
  $('chrono-oui').checked = sauvegarde.chrono;
  reglerReponse('reponse', afficherMenu);
  const enCours = Object.values(sauvegarde.parties).filter((p) => estGroupe(p.id)).sort((a, b) => b.date - a.date)[0];
  const suite = enCours ? groupe(enCours.id) : prochain();
  const taper = enCours ? Boolean(enCours.taper) : sauvegarde.taper;
  $('continuer').textContent = suite ? `Continuer : ${enCours ? nomPartie(enCours.id) : nomGroupe(suite.r, suite.i)}` : 'Une région au hasard';
  $('continuer').onclick = () => (suite ? apprendre(suite.r, suite.i, taper) : auHasard());
  const morceaux = [];
  const erreurs = Object.keys(sauvegarde.erreurs).length; const reprise = sauvegarde.parties.erreurs;
  if (erreurs || reprise) {
    morceaux.push(titre('Rejouer mes erreurs'), grille(tuile(
      reprise ? 'Reprendre mes erreurs' : `${Math.min(erreurs, MAX_ERREURS)} ${erreurs > 1 ? 'capitales' : 'capitale'} à revoir`,
      reprise ? `En cours, ${avancement(reprise)}` : (erreurs > MAX_ERREURS ? `Les plus ratées d'abord, sur ${erreurs}` : 'Ratées pendant les tests'),
      () => rejouerErreurs(), `large ${reprise ? 'en-cours' : ''}`)));
  }
  for (const [id, n] of Object.entries(CONTINENTS)) {
    const siennes = Object.keys(REGIONS).filter((r) => REGIONS[r].continent === id);
    morceaux.push(titre(n), grille(...siennes.map((r) => {
      const fait = apprisDans(r); const total = GROUPES[r].length; const record = sauvegarde.records[avecMode(r, sauvegarde.taper)];
      const ouverte = sauvegarde.parties[avecMode(r, sauvegarde.taper)] || GROUPES[r].some((_, i) => sauvegarde.parties[avecMode(`groupe:${r}:${i}`, sauvegarde.taper)]);
      const detail = [`${TERRAINS.get(r).codes.length} capitales`, fait && `${fait} / ${total} appris`, record && direRecord(record), ouverte && 'en cours'];
      return tuile(REGIONS[r].nom, detail.filter(Boolean).slice(-2).join(', '), () => afficherRegion(r), ouverte ? 'en-cours' : '');
    }), ...(siennes.length > 1 ? [tuileTest(id, 'Tester tout le continent')] : [])));
  }
  morceaux.push(titre('Monde'), grille(tuileTest('monde', 'Tester le monde entier')));
  $('choix').replaceChildren(...morceaux);
  montrer('menu');
}

function afficherRegion(r) {
  quitterPartie(); region = r;
  reglerReponse('region-reponse', () => afficherRegion(r));
  $('region-nom').textContent = REGIONS[r].nom;
  $('region-choix').replaceChildren(
    titre('Apprendre'),
    grille(...GROUPES[r].map((codes, i) => {
      const cours = sauvegarde.parties[avecMode(`groupe:${r}:${i}`, sauvegarde.taper)]; const su = sauvegarde.appris[`${r}:${i}`];
      const t = `${su ? '✓ ' : ''}${GROUPES[r].length > 1 ? `Groupe ${i + 1}` : 'Les capitales'}${cours ? ', en cours' : ''}`;
      return tuile(t, codes.map(nom).join(', '), () => apprendre(r, i), cours ? 'en-cours' : '');
    })),
    titre('Me tester'), grille(tuileTest(r, 'Toute la région')),
  );
  paires($('region-liste'), TERRAINS.get(r).codes, false);
  montrer('region');
}

/* ---------- Lancer une partie ---------- */

const nouvelle = (id, taper, etape, codes, file) => ({
  id, taper, etape, codes, file, total: file.length, vues: [], rates: [], choix: null, relies: [], ordre: melanger(codes), ms: 0,
  sansChrono: estGroupe(id) || !sauvegarde.chrono,
});

// Toutes les capitales du groupe, puis tous les pays, sans poser deux fois de suite le même.
function questionsGroupe(codes) {
  const a = melanger(codes); const b = melanger(codes);
  if (a[a.length - 1] === b[0]) b.push(b.shift());
  return [...a.map((c) => `c:${c}`), ...b.map((c) => `p:${c}`)];
}
const questionsTest = (codes) => melanger(codes).map((c) => `${Math.random() < 0.5 ? 'c' : 'p'}:${c}`);

function apprendre(r, i, taper = sauvegarde.taper) {
  region = r;
  const id = avecMode(`groupe:${r}:${i}`, taper);
  ouvrir(sauvegarde.parties[id] || nouvelle(id, taper, 'voir', GROUPES[r][i], questionsGroupe(GROUPES[r][i])));
}
function tester(ou, taper = sauvegarde.taper) {
  region = REGIONS[ou] ? ou : null;
  const id = avecMode(ou, taper); const { codes } = TERRAINS.get(ou);
  ouvrir(sauvegarde.parties[id] || nouvelle(id, taper, 'quiz', codes, questionsTest(codes)));
}
function rejouerErreurs(taper = sauvegarde.taper) {
  region = null;
  const codes = Object.keys(sauvegarde.erreurs).sort((a, b) => sauvegarde.erreurs[b] - sauvegarde.erreurs[a]).slice(0, MAX_ERREURS);
  ouvrir(sauvegarde.parties.erreurs || nouvelle('erreurs', taper, 'quiz', codes, questionsTest(codes)));
}

function ouvrir(p) {
  arreter();
  partie = { ...p };
  if (!sauvegarde.chrono) partie.sansChrono = true;
  finie = false; enPause = false; pris = null;
  $('panneau').hidden = true; $('pause').hidden = false;
  $('chrono').hidden = partie.sansChrono;
  $('quiz').classList.toggle('taper', Boolean(partie.taper)); $('champ').hidden = !partie.taper;
  montrer('jeu'); scrollTo(0, 0); ajuster();
  afficherEtape();
  depuis = performance.now(); afficherChrono();
  enregistrer();
}

function afficherEtape() {
  bloquer(400);
  const etape = finie ? 'fin' : partie.etape;
  for (const id of ['voir', 'relier', 'quiz', 'fin']) $(id).hidden = id !== etape;
  $(etape).scrollTop = 0;
  if (etape === 'voir') {
    $('compteur').textContent = partie.taper ? 'Étape 1 / 2' : 'Étape 1 / 3';
    $('voir-titre').textContent = nomPartie(partie.id);
    paires($('voir-liste'), partie.codes, true);
  } else if (etape === 'relier') preparerRelier();
  else if (etape === 'quiz') { demander(); viser(); }
}

// Au clavier, on passe directement au rappel, sans associer.
$('voir-suite').onclick = () => { partie.etape = partie.taper ? 'quiz' : 'relier'; afficherEtape(); enregistrer(); };

/* ---------- Associer ---------- */

const bouton = (texte, action) => {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'choix'; b.textContent = texte; b.onclick = action; return b;
};

function preparerRelier() {
  $('compteur').textContent = 'Étape 2 / 3';
  pris = null;
  $('relier-message').textContent = 'Touche un pays, puis sa capitale.';
  for (const [colonne, codes, texte] of [['pays', partie.codes, nom], ['capitales', partie.ordre, capitale]]) {
    $(`col-${colonne}`).replaceChildren(...codes.map((c) => {
      const b = bouton(texte(c), () => prendre(colonne, c)); b.dataset.code = c; return b;
    }));
  }
  peindreRelier();
}

const carte = (colonne, code) => $(`col-${colonne}`).querySelector(`[data-code="${code}"]`);

function peindreRelier() {
  for (const colonne of ['pays', 'capitales']) {
    for (const b of $(`col-${colonne}`).children) {
      const fait = partie.relies.includes(b.dataset.code);
      b.className = `choix ${fait ? 'bon fait' : ''} ${pris && pris.colonne === colonne && pris.code === b.dataset.code ? 'pris' : ''}`;
      b.setAttribute('aria-pressed', String(Boolean(pris && pris.colonne === colonne && pris.code === b.dataset.code)));
      b.disabled = fait;
    }
  }
  $('relier-suite').classList.toggle('cache', partie.relies.length < partie.codes.length);
}

function prendre(colonne, code) {
  if (enPause) return;
  if (!pris || pris.colonne === colonne) {
    pris = pris && pris.code === code ? null : { colonne, code };
    peindreRelier(); return;
  }
  const premier = pris; pris = null;
  if (premier.code === code) {
    partie.relies = [...partie.relies, code];
    $('relier-message').textContent = partie.relies.length === partie.codes.length ? 'Tout est associé.' : `✓ ${nom(code)} : ${capitale(code)}`;
    peindreRelier(); enregistrer();
  } else {
    const ville = colonne === 'capitales' ? code : premier.code;
    peindreRelier();
    carte(premier.colonne, premier.code).classList.add('faux'); carte(colonne, code).classList.add('faux');
    $('relier-message').textContent = `Non, ${capitale(ville)} va avec : ${nom(ville)}. Essaie encore.`;
  }
}
$('relier-suite').onclick = () => { partie.etape = 'quiz'; afficherEtape(); enregistrer(); };

/* ---------- Questions ---------- */

function proposer(code) {
  const siens = estGroupe(partie.id) ? partie.codes : [];
  const voisins = TERRAINS.get(pays.get(code).region).codes;
  const choix = [code];
  for (const c of [...melanger(siens), ...melanger(voisins)]) {
    if (choix.length < 4 && !choix.includes(c) && !choix.some((x) => ambigu(x, c))) choix.push(c);
  }
  return melanger(choix);
}

function demander() {
  clearTimeout(attente); attente = 0; repondu = false; bloquer(500);
  if (!partie.file.length) { terminer(); return; }
  const [sens, code] = partie.file[0].split(':');
  if (!partie.taper && !partie.choix) partie.choix = proposer(code);
  const texte = sens === 'c' ? nom(code) : capitale(code);
  $('nom').textContent = texte; $('nom').classList.toggle('long', texte.length > 18);
  $('demande').textContent = sens === 'c' ? 'Quelle est sa capitale ?' : 'C\'est la capitale de quel pays ?';
  $('compteur').textContent = `${estGroupe(partie.id) ? (partie.taper ? 'Étape 2 / 2 : ' : 'Étape 3 / 3 : ') : ''}${score(partie.total - partie.file.length, partie.total)}`;
  $('champ').value = ''; $('champ').placeholder = sens === 'c' ? 'Capitale' : 'Pays'; $('champ').setAttribute('aria-label', $('champ').placeholder);
  $('passe').hidden = !partie.taper;
  $('reponses').replaceChildren(...(partie.taper ? [] : partie.choix).map((c) => {
    const b = bouton(sens === 'c' ? capitale(c) : nom(c), () => repondre(c)); b.dataset.code = c; return b;
  }));
  $('retour').textContent = ''; $('suite').classList.add('cache');
}

// choisi : code du pays, ou null pour « Je passe ». pause : temps de lecture après une bonne réponse.
function repondre(choisi, pause = 600, texte = '') {
  if (repondu || enPause || finie) return;
  repondu = true; bloquer(250); $('passe').hidden = true;
  const question = partie.file[0]; const code = question.split(':')[1];
  const juste = choisi === code; const premiere = !partie.vues.includes(question);
  if (premiere) {
    partie.vues = [...partie.vues, question];
    if (!juste) partie.rates = [...partie.rates, question];
    if (!estGroupe(partie.id)) {
      const { erreurs } = sauvegarde;
      if (!juste) erreurs[code] = Math.min(4, (erreurs[code] || 1) + 1);
      else if (erreurs[code] && --erreurs[code] <= 0) delete erreurs[code];
    }
  }
  const reste = partie.file.slice(1);
  if (!juste) reste.splice(ECART, 0, question);
  partie.file = reste; partie.choix = null;
  enregistrer();
  for (const b of $('reponses').children) {
    b.setAttribute('aria-disabled', 'true');
    if (b.dataset.code === code) { b.classList.add('bon'); b.prepend('✓ '); }
    else if (b.dataset.code === choisi) { b.classList.add('faux'); b.prepend('✗ '); }
  }
  if (juste) {
    $('retour').textContent = texte || `✓ ${nom(code)} : ${capitale(code)}`;
    attente = setTimeout(demander, pause);
  } else {
    $('retour').textContent = `${nom(code)} : ${capitale(code)}. ${NOTES[code] || 'Ça reviendra dans un instant.'}`;
    $('suite').classList.remove('cache');
  }
}
// Après une bonne réponse, toucher l'écran passe tout de suite à la question suivante.
$('quiz').addEventListener('click', () => { if (attente && performance.now() >= bloque) demander(); });
$('suite').onclick = () => { if (repondu && !enPause) demander(); };

/* ---------- Taper la réponse ---------- */

const viser = () => { if (partie?.taper && partie.etape === 'quiz' && !finie && !enPause) $('champ').focus({ preventScroll: true }); };
const enQuiz = () => partie && !finie && !enPause && partie.etape === 'quiz';

// Tout ce qui est vrai est accepté : Le Cap pour l'Afrique du Sud, la Palestine pour Jérusalem.
function lireReponse(fini) {
  const [sens, code] = partie.file[0].split(':'); const texte = $('champ').value;
  const codes = (sens === 'c' ? chercherCapitale : chercherPays)(texte, fini);
  const juste = codes.includes(code) || (sens === 'p' && codes.some((c) => accepte(pays.get(c), pays.get(code))));
  return { sens, code, texte, codes, juste };
}
function validerJuste({ sens, code, texte, codes }) {
  const p = pays.get(code); const s = simplifier(texte);
  const paire = `${p.fr} : ${p.capitale}`;
  if (!codes.includes(code)) repondre(code, 2200, `✓ ${nom(codes[0])} va aussi. Ici, c'était : ${nom(code)}`);
  else if (sens === 'c' && s !== simplifier(p.capitale)) repondre(code, NOTES[code] ? 2600 : 1500, `✓ ${paire}${NOTES[code] ? `. ${NOTES[code]}` : ''}`);
  else repondre(code, 600, `✓ ${paire}`);
}

// Dès que la réponse est juste, elle est validée. Entrée sert à proposer autre chose, et compte donc comme une erreur si c'est faux.
$('champ').addEventListener('input', () => {
  if (!enQuiz()) return;
  if (repondu) {
    // La fin du mot arrive encore : on attend avant de passer à la question suivante.
    if (attente) { clearTimeout(attente); attente = setTimeout(demander, 700); }
    return;
  }
  const r = lireReponse(false);
  if (r.juste) validerJuste(r); else $('retour').textContent = '';
});
function envoyer() {
  if (!$('champ').value.trim()) return;
  const r = lireReponse(true);
  if (r.juste) validerJuste(r);
  else if (r.codes.length) repondre(r.codes[0]);
  else $('retour').textContent = `Je ne connais pas ${r.sens === 'c' ? 'cette capitale' : 'ce pays'}. Vérifie l'orthographe, ou passe.`;
}
$('passe').onclick = () => { if (!enPause) { repondre(null); viser(); } };
// Toucher ces boutons ne doit pas fermer le clavier du téléphone.
for (const id of ['passe', 'suite']) $(id).addEventListener('mousedown', (e) => { if (partie?.taper) e.preventDefault(); });

// La partie tient au-dessus du clavier du téléphone.
const fenetre = window.visualViewport;
function ajuster() {
  if (!partie) return;
  if (scrollY) scrollTo(0, 0);
  const h = fenetre ? fenetre.height : innerHeight;
  $('jeu').style.height = `${h}px`; $('jeu').style.top = `${fenetre ? fenetre.offsetTop : 0}px`;
  $('jeu').classList.toggle('court', h < 480);
}
if (fenetre) { fenetre.addEventListener('resize', ajuster); fenetre.addEventListener('scroll', ajuster); }
addEventListener('resize', ajuster);

// Sans saisie, au clavier du Mac : 1 à 4 pour répondre, Entrée pour la suite.
addEventListener('keydown', (e) => {
  if (!enQuiz() || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (partie.taper) {
    if (e.key === 'Enter' && !repondu && !e.isComposing && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); envoyer(); return; }
    if (e.key.length === 1 && document.activeElement !== $('champ')) viser();
  } else {
    const b = $('reponses').children[Number(e.key) - 1];
    if (b && !repondu) { b.click(); return; }
  }
  if (e.key === 'Enter' && repondu && !attente) { e.preventDefault(); if (performance.now() >= bloque) demander(); }
});

/* ---------- Chronomètre, pause, fin ---------- */

function afficherChrono() { $('chrono').textContent = duree(ecoule()); }
function arreter() {
  clearTimeout(attente); attente = 0;
  if (depuis) { partie.ms = ecoule(); depuis = 0; }
}
setInterval(() => { if (partie && depuis) afficherChrono(); }, 1000);

function mettreEnPause() {
  if (!partie || finie || enPause) return;
  arreter(); enPause = true; enregistrer(); $('champ').blur();
  $('panneau-texte').textContent = `${nomPartie(partie.id)}, ${avancement(partie)}. Ta partie est gardée, même si tu fermes l'appli.`;
  $('panneau').hidden = false;
  $('reprendre').focus({ preventScroll: true });
}

function terminer() {
  // Le record compte dès que chaque question a été posée une fois.
  const complet = !partie.file.length || (!estGroupe(partie.id) && partie.vues.length === partie.total);
  arreter(); finie = true; enPause = false; $('champ').blur();
  $('panneau').hidden = true; $('pause').hidden = true; $('compteur').textContent = nomPartie(partie.id); $('chrono').hidden = true;
  const { id, taper } = partie;
  delete sauvegarde.parties[id];
  const vues = partie.vues.length; const n = vues - partie.rates.length;
  const ms = partie.sansChrono ? null : Math.round(partie.ms);
  let commentaire = ''; let entete = `${score(n, vues)} du premier coup${ms != null && complet ? `, en ${duree(ms)}` : ''}`;
  if (complet && !partie.rates.length) entete = `Sans faute ! ${entete}`;
  const boutons = [];
  const ajouter = (texte, action) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = texte; b.onclick = action; if (boutons.length) b.className = 'discret'; boutons.push(b); };
  if (estGroupe(id)) {
    const { r, i } = groupe(id);
    sauvegarde.appris[`${r}:${i}`] = true;
    commentaire = `${apprisDans(r)} / ${GROUPES[r].length} ${GROUPES[r].length > 1 ? 'groupes appris' : 'groupe appris'} dans cette région.`;
    const suivant = prochain(r);
    if (suivant) ajouter(`Groupe ${suivant.i + 1}`, () => apprendre(r, suivant.i, taper));
    ajouter('Tester toute la région', () => tester(r, taper));
    ajouter('Refaire ce groupe', () => apprendre(r, i, taper));
  } else {
    if (!complet) commentaire = `Partie arrêtée après ${vues} sur ${partie.codes.length} : elle ne compte pas pour ton record.`;
    else if (id === 'erreurs') commentaire = 'Une capitale quitte tes erreurs quand tu l\'as assez retrouvée du premier coup.';
    else {
      const ancien = sauvegarde.records[id];
      if (!ancien || n > ancien.n || (n === ancien.n && ms != null && (ancien.ms == null || ms < ancien.ms))) {
        sauvegarde.records[id] = { n, total: vues, ms };
        commentaire = ancien ? `Nouveau record ! Avant : ${score(ancien.n, ancien.total)}${ancien.ms != null ? ` en ${duree(ancien.ms)}` : ''}.` : 'Premier record enregistré.';
      } else commentaire = `Ton record : ${score(ancien.n, ancien.total)}${ancien.ms != null ? ` en ${duree(ancien.ms)}` : ''}.`;
    }
    if (Object.keys(sauvegarde.erreurs).length) ajouter('Rejouer mes erreurs', () => { delete sauvegarde.parties.erreurs; rejouerErreurs(taper); });
    if (id !== 'erreurs') ajouter('Recommencer', () => tester(terrain(id), taper));
  }
  if (region) { const r = region; ajouter('Retour à la région', () => afficherRegion(r)); }
  ajouter('Toutes les régions', afficherMenu);
  enregistrer();
  $('score').textContent = entete; $('commentaire').textContent = commentaire;
  $('fin-boutons').replaceChildren(...boutons);
  const rates = [...new Set(partie.rates.map((q) => q.split(':')[1]))];
  $('rates-titre').textContent = rates.length ? 'À revoir :' : '';
  paires($('fin-rates'), rates, true);
  afficherEtape();
}

$('pause').onclick = mettreEnPause;
$('reprendre').onclick = () => {
  enPause = false; $('panneau').hidden = true; depuis = performance.now();
  // La bonne réponse venait d'être donnée : on passe à la question suivante.
  if (partie.etape === 'quiz' && repondu && $('suite').classList.contains('cache')) demander();
  viser();
};
const revenir = () => (region ? afficherRegion(region) : afficherMenu());
$('quitter').onclick = revenir;
$('abandonner').onclick = () => {
  if (!estGroupe(partie.id) && partie.vues.length && partie.file.length) { terminer(); return; }
  if (!partie.file.length) { terminer(); return; }
  arreter(); delete sauvegarde.parties[partie.id]; partie = null; enregistrer(); revenir();
};
$('region-retour').onclick = afficherMenu;
$('chrono-oui').onchange = (e) => { sauvegarde.chrono = e.target.checked; enregistrer(); };

function auHasard() {
  const restantes = Object.keys(GROUPES).filter((r) => prochain(r));
  const parmi = restantes.length ? restantes : Object.keys(GROUPES);
  const r = parmi[Math.floor(Math.random() * parmi.length)];
  const g = prochain(r);
  if (g) apprendre(r, g.i); else tester(r);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) mettreEnPause(); });
addEventListener('pagehide', mettreEnPause);

afficherMenu();
if (location.hash === '#hasard') {
  history.replaceState(null, '', location.pathname);
  auHasard();
}
