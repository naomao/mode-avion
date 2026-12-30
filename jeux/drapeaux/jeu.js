import { CONTINENTS } from '../../donnees/pays.js';
import { lire, ecrire } from '../../commun/sauvegarde.js';
import { TERRAINS, pays, score, duree } from '../../commun/terrains.js';
import { adresse, camembert, LARGEUR, HAUTEUR } from '../../commun/drapeaux.js';
import { trouver, chercherPays } from '../../donnees/noms.js';
import { MORCEAUX, GRIS, COULEURS, TRUCAGES } from './questions.js';
import { JUMEAUX } from './jumeaux.js';

const MAX = 20;
const NIVEAUX = 10; const PAS_ZOOM = 1300; const PAS_CLAVIER = 2600; const DEPART = 0.09; // zoom : 10 plans, le premier montre 9 % de la largeur
const $ = (id) => document.getElementById(id);

const MODES = {
  classique: { nom: 'Classique', texte: 'Le drapeau entier, tout simplement.' },
  morceau: { nom: 'Un morceau', texte: 'Un petit bout du drapeau.' },
  zoom: { nom: 'Zoom arrière', texte: 'Très gros plan qui recule. Plus tu réponds tôt, plus tu marques.' },
  gris: { nom: 'Sans couleurs', texte: 'Le drapeau en gris.' },
  couleurs: { nom: 'Couleurs seules', texte: 'La part de chaque couleur, sans le dessin.' },
  jumeaux: { nom: 'Jumeaux', texte: 'Les drapeaux qu\'on confond.' },
  intrus: { nom: 'L\'intrus', texte: 'Quatre drapeaux, un seul est faux. Le mât est toujours à gauche.' },
};
const ENDROITS = ['monde', ...Object.keys(CONTINENTS)];

// Impossibles à départager sans voir les proportions, ou à un bleu près : au clavier, les deux sont acceptés.
const PAREILS = { MC: ['ID'], ID: ['MC'], TD: ['RO'], RO: ['TD'] };

// parties et records : « mode:terrain », puis « :taper » et « :tous » ou « :subite » selon les réglages → partie ou record. erreurs : « mode:code » → nombre de fois à retrouver
const sauvegarde = { parties: {}, records: {}, erreurs: {}, terrain: 'monde', taper: false, longueur: 'courte', chrono: false, ...lire('drapeaux', {}) };
// Avant la mort subite (0.6 et 0.7), le réglage s'appelait « tous ».
if ('tous' in sauvegarde) { if (sauvegarde.tous) sauvegarde.longueur = 'tous'; delete sauvegarde.tous; }
// partie : id, questions, i (question en cours), points, rates (numéros des questions ratées), niveau (zoom), taper, ms, sansChrono
// question : m (mode), c (code du pays), choix (codes), v (numéro du morceau), t (trucage), f (numéro de la famille de jumeaux)
let partie = null;
let finie = false; let enPause = false; let depuis = 0; let repondu = false;
let attente = 0; let recul = 0; let dessin = 0;

// Un toucher en trop, juste après une réponse ou un changement d'écran, ne doit rien valider.
let bloque = 0;
const bloquer = (ms) => { bloque = performance.now() + ms; };
$('jeu').addEventListener('click', (e) => {
  if (performance.now() < bloque && !e.target.closest('#pause, #panneau')) { e.stopPropagation(); e.preventDefault(); }
}, true);

const nom = (code) => pays.get(code).fr;
const mode = (id) => id.split(':')[0];
const terrain = (id) => id.split(':')[1];
const options = (id) => id.split(':').slice(2);
const estSubite = (id) => options(id).includes('subite');
const identifiant = (m) => [m, sauvegarde.terrain, sauvegarde.taper && 'taper', sauvegarde.longueur !== 'courte' && sauvegarde.longueur].filter(Boolean).join(':');
const nomPartie = (id) => (id === 'erreurs' ? 'Mes erreurs'
  : [MODES[mode(id)].nom, TERRAINS.get(terrain(id)).nom, options(id).includes('tous') && 'tous', estSubite(id) && 'mort subite', options(id).includes('taper') && 'au clavier'].filter(Boolean).join(', '));
const enPoints = (id) => mode(id) === 'zoom';
const maximum = (p) => p.questions.length * (enPoints(p.id) ? NIVEAUX : 1);

function melanger(liste) {
  const m = [...liste];
  for (let i = m.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [m[i], m[j]] = [m[j], m[i]]; }
  return m;
}
const unParmi = (liste) => liste[Math.floor(Math.random() * liste.length)];

/* ---------- Fabriquer les questions ---------- */

// Trois mauvaises réponses, prises parmi les plus ressemblantes.
const avecVoisins = (code, liste) => melanger([code, ...melanger(liste.split(' ').slice(0, 6)).slice(0, 3)]);

const mots = (s) => (s ? s.split(' ') : []);
function fabriquer(m, c, t, taper) {
  if (m === 'classique') {
    const proches = [...JUMEAUX.filter((f) => f.codes.includes(c)).flatMap((f) => f.codes), ...MORCEAUX[c].flatMap((x) => mots(x[2]))];
    return { m, c, choix: avecVoisins(c, [...new Set(proches)].filter((x) => x !== c && !PAREILS[c]?.includes(x)).join(' ')) };
  }
  if (m === 'morceau' || m === 'zoom') {
    // Au clavier, on évite les morceaux qui vont à trop de pays.
    const pareils = MORCEAUX[c].map((x) => mots(x[3]).length); const limite = taper ? Math.max(2, Math.min(...pareils)) : Infinity;
    const v = unParmi(pareils.map((_, i) => i).filter((i) => pareils[i] <= limite));
    return { m, c, v, choix: avecVoisins(c, MORCEAUX[c][v][2]) };
  }
  if (m === 'couleurs') return { m, c, choix: avecVoisins(c, COULEURS[c][1]) };
  if (m === 'gris') return { m, c, choix: avecVoisins(c, GRIS[c][0]) };
  if (m === 'jumeaux') {
    const familles = JUMEAUX.map((_, f) => f).filter((f) => JUMEAUX[f].codes.includes(c));
    if (!familles.length) return null;
    const f = unParmi(familles);
    return { m, c, f, choix: melanger(JUMEAUX[f].codes) };
  }
  if (!TRUCAGES[c]) return null;
  // Les vrais viennent plutôt du même terrain : ça ressemble plus.
  const autres = melanger(TERRAINS.get(t).codes).filter((x) => x !== c).slice(0, 3);
  return { m, c, t: unParmi(TRUCAGES[c]), choix: melanger([c, ...autres]) };
}

function nouvelle(id) {
  const taper = id === 'erreurs' ? sauvegarde.taper : options(id).includes('taper');
  let questions;
  if (id === 'erreurs') {
    questions = Object.keys(sauvegarde.erreurs).sort((a, b) => sauvegarde.erreurs[b] - sauvegarde.erreurs[a]).slice(0, MAX)
      .map((e) => { const [m, c] = e.split(':'); return fabriquer(m, c, pays.get(c).continent, taper); });
    questions = melanger(questions.filter(Boolean));
  } else {
    questions = melanger(TERRAINS.get(terrain(id)).codes).map((c) => fabriquer(mode(id), c, terrain(id), taper)).filter(Boolean).slice(0, options(id).includes('tous') || estSubite(id) ? Infinity : MAX);
  }
  return { id, questions, i: 0, points: 0, rates: [], niveau: 0, taper, ms: 0, sansChrono: !sauvegarde.chrono };
}

/* ---------- Sauvegarde ---------- */

const ecoule = () => partie.ms + (depuis ? performance.now() - depuis : 0);

function enregistrer() {
  if (partie && !finie) sauvegarde.parties[partie.id] = { ...partie, ms: Math.round(ecoule()), date: Date.now() };
  if (!ecrire('drapeaux', sauvegarde)) $('retour').textContent = 'Sauvegarde impossible sur cet appareil';
  const parfaits = Object.values(sauvegarde.records).filter((r) => r.n === r.total).length;
  const nb = Object.keys(sauvegarde.records).length;
  const complet = [['classique:monde:taper:tous', 'Tous au clavier'], ['classique:monde:tous', 'Tous']].filter(([id]) => sauvegarde.records[id]).map(([id, t]) => `${t} ${score(sauvegarde.records[id].n, sauvegarde.records[id].total)}`);
  const enCours = Object.values(sauvegarde.parties).sort((a, b) => b.date - a.date)[0];
  ecrire('resume:drapeaux', {
    record: [...complet, nb && `${nb} ${nb > 1 ? 'records' : 'record'}${parfaits ? `, ${parfaits} sans faute` : ''}`].filter(Boolean).join(' · '),
    enCours: enCours ? `${nomPartie(enCours.id)}, ${score(enCours.i, enCours.questions.length)}` : '',
  });
}

/* ---------- Menu ---------- */

function tuile(titre, details, action, enCours) {
  const b = document.createElement('button'); b.type = 'button'; b.className = `tuile ${enCours ? 'en-cours' : ''}`;
  b.append(titre, ...details.filter(Boolean).map((d) => { const s = document.createElement('small'); s.textContent = d; return s; }));
  b.onclick = action; return b;
}
const direRecord = (r, id) => (estSubite(id) && r.n < r.total ? `Record ${enPoints(id) ? `${r.n} points` : `${r.n} d'affilée`}` : `${r.n === r.total ? '✓ ' : ''}Record ${score(r.n, r.total)}${r.ms != null ? ` en ${duree(r.ms)}` : ''}`);
const direCours = (p) => p && `En cours, ${score(p.i, p.questions.length)}`;

function puces(id, reglage, choix) {
  $(id).replaceChildren(...choix.map(([valeur, texte], i) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = texte;
    b.setAttribute('aria-pressed', String(valeur === sauvegarde[reglage]));
    b.onclick = () => { sauvegarde[reglage] = valeur; enregistrer(); afficherMenu(); $(id).children[i].focus({ preventScroll: true }); };
    return b;
  }));
}

function afficherMenu() {
  if (partie) { arreter(); enregistrer(); }
  partie = null;
  $('chrono-oui').checked = sauvegarde.chrono;
  puces('terrains', 'terrain', ENDROITS.map((t) => [t, TERRAINS.get(t).nom]));
  puces('reponse', 'taper', [[false, 'Je touche'], [true, 'Je tape']]);
  puces('longueur', 'longueur', [['courte', `${MAX} drapeaux`], ['tous', 'Tous'], ['subite', 'Mort subite']]);
  $('longueur-texte').textContent = { courte: '', tous: '', subite: 'Mort subite : à la première erreur, c\'est fini. Le record est ta plus longue série.' }[sauvegarde.longueur];
  $('modes').replaceChildren(...Object.entries(MODES).map(([m, { nom: titre, texte }]) => {
    const id = identifiant(m); const cours = sauvegarde.parties[id]; const record = sauvegarde.records[id];
    return tuile(titre, [texte, cours ? direCours(cours) : record && direRecord(record, id)], () => jouer(id), cours);
  }));
  const n = Object.keys(sauvegarde.erreurs).length; const reprise = sauvegarde.parties.erreurs;
  $('erreurs').replaceChildren();
  if (n || reprise) {
    const h = document.createElement('h2'); h.textContent = 'Rejouer mes erreurs';
    const t = reprise ? tuile('Reprendre mes erreurs', [direCours(reprise)], () => jouer('erreurs'), true)
      : tuile(`${Math.min(n, MAX)} ${n > 1 ? 'drapeaux' : 'drapeau'} à revoir`, [n > MAX ? `Les plus ratés d'abord, sur ${n}` : 'Tous les modes mélangés'], () => jouer('erreurs'));
    const g = document.createElement('div'); g.className = 'grille'; t.classList.add('large'); g.append(t);
    $('erreurs').append(h, g);
  }
  montrer('menu');
}

function montrer(ecran) {
  for (const id of ['menu', 'jeu']) $(id).hidden = id !== ecran;
  document.body.classList.toggle('en-jeu', ecran === 'jeu');
}

function jouer(id) {
  arreter();
  partie = { ...(sauvegarde.parties[id] || nouvelle(id)) };
  if (!sauvegarde.chrono) partie.sansChrono = true;
  finie = false; enPause = false;
  $('panneau').hidden = true; $('pause').hidden = false; $('fin').hidden = true; $('quiz').hidden = false;
  $('chrono').hidden = partie.sansChrono;
  montrer('jeu'); scrollTo(0, 0);
  $('quiz').classList.toggle('taper', Boolean(partie.taper)); $('champ').hidden = !partie.taper; $('passe').hidden = !partie.taper;
  ajuster(); viser();
  depuis = performance.now(); afficherChrono();
  demander();
  enregistrer();
}

/* ---------- Dessiner ---------- */

// L'image n'est montrée qu'une fois prête, pour ne pas clignoter.
function dessiner(url, { gris = false, forme = 0, texte = 'Drapeau à deviner' } = {}, prete = () => {}) {
  const numero = ++dessin; const img = new Image(); img.alt = texte; if (gris) img.className = 'gris';
  img.src = url;
  img.decode().catch(() => {}).then(() => { if (numero !== dessin) return;
    let vu = img;
    if (forme) { vu = document.createElement('div'); vu.className = 'cadre'; img.style.setProperty('--forme', forme); vu.append(img); }
    $('vue').replaceChildren(vu); prete();
  });
}
const petite = (code, options) => { const i = new Image(); i.alt = ''; i.src = adresse(code, options); return i; };

// Le plan s'élargit à chaque niveau, autour du morceau, sans sortir du drapeau.
function plan(q, niveau) {
  const [x, y] = MORCEAUX[q.c][q.v]; const part = DEPART * (1 / DEPART) ** (niveau / (NIVEAUX - 1));
  const l = LARGEUR * part; const h = HAUTEUR * part;
  const borner = (v, max) => Math.max(0, Math.min(max, v));
  return [borner(x + LARGEUR / 8 - l / 2, LARGEUR - l), borner(y + HAUTEUR / 8 - h / 2, HAUTEUR - h), l, h];
}

function montrerPlan() {
  const q = partie.questions[partie.i]; const numero = partie.i;
  $('points').textContent = `${NIVEAUX - partie.niveau} ${partie.niveau < NIVEAUX - 1 ? 'points' : 'point'}`;
  dessiner(adresse(q.c, { vue: plan(q, partie.niveau) }), {}, () => {
    clearTimeout(recul);
    if (partie && partie.i === numero && !repondu && !enPause && partie.niveau < NIVEAUX - 1) recul = setTimeout(() => { partie.niveau++; montrerPlan(); }, partie.taper ? PAS_CLAVIER : PAS_ZOOM);
  });
}

/* ---------- Questions ---------- */

// Les seules formes qui séparent Monaco de l'Indonésie : ici, on garde les vraies proportions.
const FORMES = { MC: 5 / 4, ID: 3 / 2, PL: 8 / 5, SG: 3 / 2 };
const vraiesFormes = (q) => q.m === 'jumeaux' && q.choix.includes('MC') && q.choix.includes('ID');

function demander() {
  clearTimeout(attente); attente = 0; clearTimeout(recul); repondu = false; bloquer(500);
  if (partie.i >= partie.questions.length || (estSubite(partie.id) && partie.rates.length)) { terminer(); return; }
  const q = partie.questions[partie.i]; const images = q.m === 'intrus' || (q.m === 'jumeaux' && !partie.taper);
  $('quiz').classList.toggle('images', images);
  $('compteur').textContent = estSubite(partie.id) ? `Série : ${partie.i}` : score(partie.i + 1, partie.questions.length);
  $('points').textContent = '';
  $('demande').textContent = partie.taper && q.m === 'jumeaux' ? 'Attention aux ressemblances : quel pays ?' : { classique: 'Quel pays ?', morceau: 'À quel pays est ce morceau ?', zoom: 'Quel pays ?', gris: 'Quel pays, sans ses couleurs ?', couleurs: 'Quel pays a ces couleurs ?', jumeaux: `Où est le drapeau : ${nom(q.c)} ?`, intrus: partie.taper ? 'Un seul est faux : quel pays ?' : 'Lequel est faux ?' }[q.m];
  $('champ').value = ''; $('passe').hidden = !partie.taper;
  $('retour').textContent = ''; $('vrai').replaceChildren(); $('suite').classList.add('cache');
  dessin++; $('vue').replaceChildren();
  const formes = vraiesFormes(q);
  $('reponses').replaceChildren(...(partie.taper && !images ? [] : q.choix).map((c, i) => {
    const b = document.createElement(partie.taper ? 'div' : 'button'); b.className = 'choix'; b.dataset.code = c;
    if (!partie.taper) { b.type = 'button'; b.onclick = () => repondre(c); }
    if (!images) { b.textContent = nom(c); return b; }
    const img = petite(c, { trucage: q.m === 'intrus' && c === q.c ? q.t : '', etire: formes }); const cadre = document.createElement('span'); cadre.className = 'cadre';
    img.style.setProperty('--forme', (formes && FORMES[c]) || 4 / 3); cadre.append(img);
    const legende = document.createElement('span'); legende.textContent = nom(c);
    // Pour les jumeaux et au clavier, la place du nom est gardée, mais il n'apparaît qu'après la réponse.
    if (q.m === 'jumeaux' || partie.taper) { legende.className = 'cache'; b.setAttribute('aria-label', `Drapeau ${i + 1}`); }
    b.append(cadre, legende); return b;
  }));
  if (q.m === 'zoom') montrerPlan();
  else if (q.m === 'morceau') { const [x, y] = MORCEAUX[q.c][q.v]; dessiner(adresse(q.c, { vue: [x, y, LARGEUR / 4, HAUTEUR / 4] })); }
  else if (q.m === 'gris') dessiner(adresse(q.c), { gris: true });
  else if (q.m === 'couleurs') dessiner(camembert(COULEURS[q.c][0]), { texte: `Couleurs : ${COULEURS[q.c][0].map(([, part]) => `${Math.round(part)} %`).join(', ')}` });
  else if (!images) dessiner(adresse(q.c, { etire: formes }), { forme: formes && FORMES[q.c] });
}

// Au clavier, tout pays qui va avec l'image est juste.
function convient(q, code) {
  if (code === q.c) return true;
  if (!partie.taper || q.m === 'intrus') return false;
  if (q.m === 'morceau' && mots(MORCEAUX[q.c][q.v][3]).includes(code)) return true;
  if (q.m === 'gris' && mots(GRIS[q.c][1]).includes(code)) return true;
  if (q.m === 'couleurs' && mots(COULEURS[q.c][2]).includes(code)) return true;
  return !vraiesFormes(q) && Boolean(PAREILS[q.c]?.includes(code));
}

// choisi : code du pays, ou null pour « Je passe »
function repondre(choisi) {
  if (repondu || enPause || finie) return;
  repondu = true; bloquer(250); clearTimeout(recul); $('passe').hidden = true;
  const q = partie.questions[partie.i]; const juste = convient(q, choisi);
  const gagnes = juste ? (enPoints(partie.id) ? NIVEAUX - partie.niveau : 1) : 0;
  partie.points += gagnes;
  if (!juste) partie.rates = [...partie.rates, partie.i];
  const { erreurs } = sauvegarde; const cle = `${q.m}:${q.c}`;
  if (!juste) erreurs[cle] = Math.min(4, (erreurs[cle] || 1) + 1);
  else if (erreurs[cle] && --erreurs[cle] <= 0) delete erreurs[cle];
  partie.i++; partie.niveau = 0;
  enregistrer();
  for (const b of $('reponses').children) {
    b.setAttribute('aria-disabled', 'true');
    const legende = b.querySelector('.cache'); if (legende) { legende.classList.remove('cache'); b.removeAttribute('aria-label'); }
    const signe = (s) => (b.lastElementChild || b).prepend(s);
    if (b.dataset.code === q.c) { b.classList.add('bon'); signe('✓ '); } else if (b.dataset.code === choisi) { b.classList.add('faux'); signe('✗ '); }
  }
  if (q.m === 'intrus') $('vrai').replaceChildren(petite(q.c));
  else if (q.m !== 'jumeaux' && q.m !== 'classique') dessiner(adresse(q.c), { texte: `Drapeau : ${nom(q.c)}` });
  if (juste) {
    $('retour').textContent = q.m === 'intrus' ? `✓ Le vrai : ${nom(q.c)}` : `✓ ${choisi === q.c ? nom(q.c) : `${nom(choisi)} va aussi. Ici, c'était : ${nom(q.c)}`}${enPoints(partie.id) ? `, +${gagnes}` : ''}`;
    attente = setTimeout(demander, choisi !== q.c ? 2200 : q.m === 'intrus' ? 1200 : 700);
  } else {
    $('retour').textContent = { jumeaux: `${partie.taper ? `C'était : ${nom(q.c)}. ` : ''}${JUMEAUX[q.f]?.note}`, intrus: `Le faux, c'était : ${nom(q.c)}. Voici le vrai.` }[q.m] || `C'était : ${nom(q.c)}.`;
    $('suite').textContent = estSubite(partie.id) ? 'Voir ma série' : 'Suite'; $('suite').classList.remove('cache');
  }
}
// Après une bonne réponse, toucher l'écran passe tout de suite à la question suivante.
$('quiz').addEventListener('click', () => { if (attente && performance.now() >= bloque) demander(); });
$('suite').onclick = () => { if (repondu && !enPause) demander(); };

/* ---------- Taper le nom ---------- */

const viser = () => { if (partie?.taper && !finie && !enPause) $('champ').focus({ preventScroll: true }); };
// Dès que le nom est juste, il est validé. Entrée sert à proposer un autre pays, et compte donc comme une erreur s'il est faux.
$('champ').addEventListener('input', () => {
  if (!partie || enPause || finie) return;
  if (repondu) {
    // La fin du nom arrive encore : on attend avant de passer à la question suivante.
    if (attente) { clearTimeout(attente); attente = setTimeout(demander, 700); }
    return;
  }
  const p = trouver($('champ').value);
  if (p && convient(partie.questions[partie.i], p.code)) repondre(p.code); else $('retour').textContent = '';
});
function proposer() {
  const texte = $('champ').value.trim(); if (!texte) return;
  // Une petite faute dans le bon nom est pardonnée ; un nom inconnu ne coûte rien.
  const bon = chercherPays(texte, true).find((c) => convient(partie.questions[partie.i], c));
  const p = trouver(texte);
  if (bon || p) repondre(bon || p.code); else $('retour').textContent = 'Je ne connais pas ce nom. Vérifie l\'orthographe.';
}
$('passe').onclick = () => { repondre(null); viser(); };
// Toucher ces boutons ne doit pas fermer le clavier du téléphone.
for (const id of ['passe', 'suite']) $(id).addEventListener('mousedown', (e) => { if (partie?.taper) e.preventDefault(); });

// La partie tient au-dessus du clavier du téléphone.
const fenetre = window.visualViewport;
function ajuster() {
  if (!partie) return;
  if (scrollY) scrollTo(0, 0);
  const h = fenetre ? fenetre.height : innerHeight;
  $('jeu').style.height = `${h}px`; $('jeu').style.top = `${fenetre ? fenetre.offsetTop : 0}px`;
  $('jeu').classList.toggle('court', h < 480 && innerHeight > innerWidth);
}
if (fenetre) { fenetre.addEventListener('resize', ajuster); fenetre.addEventListener('scroll', ajuster); }
addEventListener('resize', ajuster);

// Sans saisie, au clavier du Mac : 1 à 4 pour répondre, Entrée pour la suite.
addEventListener('keydown', (e) => {
  if (!partie || finie || enPause || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (partie.taper) {
    if (e.key === 'Enter' && !repondu && !e.isComposing && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); proposer(); return; }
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
  clearTimeout(attente); attente = 0; clearTimeout(recul); dessin++;
  if (depuis && partie) partie.ms = ecoule();
  depuis = 0;
}
setInterval(() => { if (partie && depuis) afficherChrono(); }, 1000);

function mettreEnPause() {
  if (!partie || finie || enPause) return;
  arreter(); enPause = true; enregistrer(); $('champ').blur();
  $('panneau-texte').textContent = `${nomPartie(partie.id)}, ${score(partie.i, partie.questions.length)}. Ta partie est gardée, même si tu fermes l'appli.`;
  $('panneau').hidden = false;
  $('reprendre').focus({ preventScroll: true });
}
$('pause').onclick = mettreEnPause;
$('reprendre').onclick = () => {
  enPause = false; $('panneau').hidden = true; depuis = performance.now(); bloquer(300);
  // Une réponse fausse reste affichée jusqu'à « Suite » ; sinon on redessine la question.
  if (!repondu || $('suite').classList.contains('cache')) demander();
  viser();
};
$('quitter').onclick = afficherMenu;
$('abandonner').onclick = () => {
  if (partie.i) { terminer(); return; }
  arreter(); delete sauvegarde.parties[partie.id]; partie = null; enregistrer(); afficherMenu();
};

function terminer() {
  arreter(); finie = true; enPause = false; bloquer(500); $('champ').blur();
  const { id, points, i, questions, rates } = partie; const subite = estSubite(id); const serie = i - rates.length;
  const complet = i === questions.length || subite; // en mort subite, toute série compte
  const ms = partie.sansChrono ? null : Math.round(partie.ms); const total = maximum(partie);
  $('panneau').hidden = true; $('pause').hidden = true; $('chrono').hidden = true; $('points').textContent = '';
  $('compteur').textContent = nomPartie(id);
  delete sauvegarde.parties[id];
  const avecTemps = (r) => `${subite ? `${r.n}${enPoints(id) ? ' points' : ' d\'affilée'}` : score(r.n, r.total)}${r.ms != null ? ` en ${duree(r.ms)}` : ''}`;
  let entete = `${i === questions.length && !rates.length ? 'Sans faute ! ' : ''}${enPoints(id) ? `${points} points sur ${i * NIVEAUX}` : score(points, i)}`;
  if (subite && serie < questions.length) entete = `Série de ${serie}${enPoints(id) ? `, ${points} points` : ''}`;
  if (ms != null && complet) entete += `, en ${duree(ms)}`;
  let commentaire;
  if (!complet) commentaire = `Partie arrêtée après ${i} sur ${questions.length} : elle ne compte pas pour ton record.`;
  else if (id === 'erreurs') commentaire = 'Un drapeau quitte tes erreurs quand tu l\'as assez retrouvé.';
  else {
    const ancien = sauvegarde.records[id];
    if (!ancien || points > ancien.n || (points === ancien.n && ms != null && (ancien.ms == null || ms < ancien.ms))) {
      sauvegarde.records[id] = { n: points, total, ms };
      commentaire = ancien ? `Nouveau record ! Avant : ${avecTemps(ancien)}.` : 'Premier record enregistré.';
    } else commentaire = `Ton record : ${avecTemps(ancien)}.`;
  }
  const boutons = [];
  const ajouter = (texte, action) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = texte; b.onclick = action; if (boutons.length) b.className = 'discret'; boutons.push(b); };
  if (id !== 'erreurs') ajouter('Rejouer', () => jouer(id));
  if (Object.keys(sauvegarde.erreurs).length) ajouter('Rejouer mes erreurs', () => { delete sauvegarde.parties.erreurs; jouer('erreurs'); });
  ajouter('Tous les modes', afficherMenu);
  enregistrer();
  $('score').textContent = entete; $('commentaire').textContent = commentaire;
  $('fin-boutons').replaceChildren(...boutons);
  $('rates-titre').textContent = rates.length ? 'À revoir :' : '';
  $('fin-rates').replaceChildren(...rates.map((r) => {
    const q = questions[r]; const li = document.createElement('li');
    const n = document.createElement('strong'); n.textContent = nom(q.c);
    const d = document.createElement('small'); d.textContent = (q.m === 'jumeaux' && JUMEAUX[q.f]?.note) || MODES[q.m].nom;
    li.append(petite(q.c), n, d); return li;
  }));
  $('quiz').hidden = true; $('fin').hidden = false; $('fin').scrollTop = 0;
}

$('chrono-oui').onchange = (e) => { sauvegarde.chrono = e.target.checked; enregistrer(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) mettreEnPause(); });
addEventListener('pagehide', mettreEnPause);

afficherMenu();
if (location.hash === '#hasard') {
  history.replaceState(null, '', location.pathname);
  jouer(identifiant(unParmi(Object.keys(MODES))));
}
