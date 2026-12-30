import { lire, ecrire } from '../../commun/sauvegarde.js';
import { pays, score } from '../../commun/terrains.js';
import { simplifier, chercherPays, chercherCapitale } from '../../donnees/noms.js';
import { QUESTIONS } from './questions.js';

const NB = 7;
const TEMPS = 25000;
const PERLE = 90;
const DISCUTABLE = 50; // points d'une réponse acceptée sans être dans la liste
const $ = (id) => document.getElementById(id);

const THEMES = {
  melange: { nom: 'Mélange', texte: 'Un peu de tout, avec une seule capitale.' },
  carte: { nom: 'Sur la carte', texte: 'Régions, voisins, mers, fleuves, montagnes.' },
  monde: { nom: 'Le monde', texte: 'Langues, monnaies, rois, histoire, sport.' },
  drapeaux: { nom: 'Les drapeaux', texte: 'De mémoire : une couleur, un oiseau, une étoile.' },
  noms: { nom: 'Les noms', texte: 'Première lettre, terminaison, longueur.' },
  capitales: { nom: 'Les capitales', texte: 'Par lettre ou par continent. Le plus dur.' },
};
const PAR_THEME = Object.groupBy ? Object.groupBy(Object.keys(QUESTIONS), (id) => QUESTIONS[id].t)
  : Object.keys(QUESTIONS).reduce((g, id) => { (g[QUESTIONS[id].t] ||= []).push(id); return g; }, {});

// parties et records : « thème:chrono » ou « thème:libre ». vues : question → nombre de fois posée.
// erreurs : questions restées sans réponse. perles : question → code de la perle trouvée.
const sauvegarde = { parties: {}, records: {}, vues: {}, erreurs: {}, perles: {}, chrono: true, ...lire('perle-rare', {}) };
// partie : id, questions, i (question en cours), reponses ({ c: code ou null, p: points }), chrono, reste (ms pour la question en cours)
let partie = null;
let finie = false; let enPause = false; let repondu = false; let depuis = 0;

// Un toucher en trop, juste après une réponse ou un changement d'écran, ne doit rien valider.
let bloque = 0;
const bloquer = (ms) => { bloque = performance.now() + ms; };
$('jeu').addEventListener('click', (e) => {
  if (performance.now() < bloque && !e.target.closest('#pause, #panneau, #champ')) { e.stopPropagation(); e.preventDefault(); bloque = Math.max(bloque, performance.now() + 350); }
}, true);

const codes = (q) => q.r.split(' ');
const nom = (q, c) => (q.c ? pays.get(c).capitale : pays.get(c).fr);
const somme = (p) => p.reponses.reduce((n, r) => n + r.p, 0);
const identifiant = (theme) => `${theme}:${sauvegarde.chrono ? 'chrono' : 'libre'}`;
const nomPartie = (id) => (id === 'erreurs' ? 'Questions à retenter' : `${THEMES[id.split(':')[0]].nom}${id.endsWith('libre') ? ', sans chrono' : ''}`);

// De 10 pour la réponse la plus évidente à 100 pour la plus rare.
function points(q, c) {
  const l = codes(q); const i = l.indexOf(c);
  return i < 0 ? DISCUTABLE : Math.round(10 + 90 * i / (l.length - 1));
}

function melanger(liste) {
  const m = [...liste];
  for (let i = m.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [m[i], m[j]] = [m[j], m[i]]; }
  return m;
}
// Les questions les moins posées d'abord : on ne revoit pas toujours les mêmes.
const tirer = (theme, n, sauf = []) => melanger(PAR_THEME[theme]).filter((id) => !sauf.includes(id)).sort((a, b) => (sauvegarde.vues[a] || 0) - (sauvegarde.vues[b] || 0)).slice(0, n);

function nouvelle(id) {
  const theme = id.split(':')[0]; let questions;
  if (id === 'erreurs') questions = melanger(Object.keys(sauvegarde.erreurs)).slice(0, NB);
  else if (theme === 'melange') {
    questions = ['capitales', 'carte', 'monde', 'drapeaux', 'noms'].flatMap((t) => tirer(t, 1));
    questions = melanger([...questions, ...tirer('carte', 1, questions), ...tirer(Math.random() < .5 ? 'monde' : 'drapeaux', 1, questions)]);
  } else questions = tirer(theme, NB);
  return { id, questions, i: 0, reponses: [], chrono: id === 'erreurs' ? sauvegarde.chrono : id.endsWith(':chrono'), reste: TEMPS };
}

/* ---------- Sauvegarde ---------- */

function enregistrer() {
  if (partie && !finie) sauvegarde.parties[partie.id] = { ...partie, reste: Math.round(reste()), date: Date.now() };
  if (!ecrire('perle-rare', sauvegarde)) $('retour').textContent = 'Sauvegarde impossible sur cet appareil';
  const record = ['melange:chrono', 'melange:libre'].map((id) => sauvegarde.records[id] && `${score(sauvegarde.records[id], NB * 100)}${id.endsWith('libre') ? ' sans chrono' : ''}`).find(Boolean);
  const n = Object.keys(sauvegarde.perles).length;
  const enCours = Object.values(sauvegarde.parties).sort((a, b) => b.date - a.date)[0];
  ecrire('resume:perle-rare', {
    record: [record, n && `${n} ${n > 1 ? 'perles' : 'perle'}`].filter(Boolean).join(' · '),
    enCours: enCours ? `${nomPartie(enCours.id)}, ${score(enCours.i, enCours.questions.length)}` : '',
  });
}
// Une question retirée du jeu ne doit pas bloquer une ancienne sauvegarde.
for (const [id, p] of Object.entries(sauvegarde.parties)) if (p.questions.some((q) => !QUESTIONS[q])) delete sauvegarde.parties[id];
for (const liste of [sauvegarde.erreurs, sauvegarde.perles]) for (const id of Object.keys(liste)) if (!QUESTIONS[id]) delete liste[id];

/* ---------- Menu ---------- */

function tuile(titre, details, action, enCours) {
  const b = document.createElement('button'); b.type = 'button'; b.className = `tuile ${enCours ? 'en-cours' : ''}`;
  b.append(titre, ...details.filter(Boolean).map((d) => { const s = document.createElement('small'); s.textContent = d; return s; }));
  b.onclick = action; return b;
}
const direCours = (p) => `En cours, question ${Math.min(p.i + 1, p.questions.length)} sur ${p.questions.length}`;

function afficherMenu() {
  if (partie) { figer(); enregistrer(); }
  partie = null;
  $('temps').replaceChildren(...[[true, '25 secondes'], [false, 'Sans chrono']].map(([valeur, texte], i) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = texte;
    b.setAttribute('aria-pressed', String(valeur === sauvegarde.chrono));
    b.onclick = () => { sauvegarde.chrono = valeur; enregistrer(); afficherMenu(); $('temps').children[i].focus({ preventScroll: true }); };
    return b;
  }));
  $('themes').replaceChildren(...Object.entries(THEMES).map(([t, { nom: titre, texte }]) => {
    const id = identifiant(t); const cours = sauvegarde.parties[id]; const record = sauvegarde.records[id];
    return tuile(titre, [texte, cours ? direCours(cours) : record != null && `Record ${score(record, NB * 100)}`], () => jouer(id), cours);
  }));
  const n = Object.keys(sauvegarde.erreurs).length; const reprise = sauvegarde.parties.erreurs;
  $('erreurs').replaceChildren();
  if (n || reprise) {
    const h = document.createElement('h2'); h.textContent = 'Rejouer mes erreurs';
    const t = tuile(reprise ? 'Reprendre mes erreurs' : `${n} ${n > 1 ? 'questions' : 'question'} à retenter`,
      [reprise ? direCours(reprise) : 'Celles où tu n\'as rien trouvé'], () => jouer('erreurs'), reprise);
    const g = document.createElement('div'); g.className = 'grille'; t.classList.add('large'); g.append(t);
    $('erreurs').append(h, g);
  }
  const perles = Object.keys(sauvegarde.perles).length;
  $('perles').textContent = perles ? `Perles trouvées : ${perles} sur ${Object.keys(QUESTIONS).length} questions` : '';
  montrer('menu');
}

function montrer(ecran) {
  for (const id of ['menu', 'jeu']) $(id).hidden = id !== ecran;
  document.body.classList.toggle('en-jeu', ecran === 'jeu');
}

function jouer(id) {
  figer();
  partie = { ...(sauvegarde.parties[id] || nouvelle(id)) };
  finie = false; enPause = false;
  $('panneau').hidden = true; $('pause').hidden = false; $('total').hidden = false; $('fin').hidden = true; $('quiz').hidden = false;
  $('sablier').hidden = !partie.chrono;
  montrer('jeu'); scrollTo(0, 0); ajuster();
  demander();
}

/* ---------- Temps ---------- */

const reste = () => Math.max(0, partie.reste - (depuis ? performance.now() - depuis : 0));
function figer() { if (partie && depuis) partie.reste = reste(); depuis = 0; }
function afficherTemps() {
  const r = reste();
  $('niveau').style.transform = `scaleX(${r / TEMPS})`;
  $('secondes').textContent = `${Math.ceil(r / 1000)} s`;
  $('sablier').classList.toggle('presse', r <= 5000);
}
setInterval(() => {
  if (!partie?.chrono || !depuis) return;
  afficherTemps();
  // À la fin du temps, le nom déjà écrit compte s'il est juste.
  if (!reste()) repondre(chercher($('champ').value).c ?? null, true);
}, 100);

/* ---------- Questions ---------- */

const question = () => QUESTIONS[partie.questions[partie.i]];
const viser = () => { if (partie && !finie && !enPause && !repondu) $('champ').focus({ preventScroll: true }); };

function demander() {
  repondu = false; bloquer(350);
  if (partie.i >= partie.questions.length) { terminer(); return; }
  const q = question();
  $('compteur').textContent = `Question ${partie.i + 1} / ${partie.questions.length}`;
  $('total').textContent = `${somme(partie)} points`;
  $('demande').textContent = q.q;
  $('champ').value = ''; $('champ').placeholder = q.c ? 'Nom de la capitale' : 'Nom du pays'; $('champ').setAttribute('aria-label', $('champ').placeholder);
  $('retour').textContent = ''; $('saisie').hidden = false; $('resultat').hidden = true;
  $('sablier').classList.remove('cache');
  depuis = performance.now(); afficherTemps(); viser(); enregistrer();
}

// Rend le code du pays si la réponse va, sinon une explication.
function chercher(texte) {
  const s = simplifier(texte); const q = question();
  if (!s) return {};
  if (q.a?.[s]) return { c: q.a[s] };
  const trouves = (q.c ? chercherCapitale : chercherPays)(texte, true);
  const possibles = [...codes(q), ...(q.m?.split(' ') || [])];
  const c = trouves.find((x) => possibles.includes(x));
  if (c) return { c };
  if (trouves.length) return { non: `${nom(q, trouves[0])} : ça ne va pas ici. Essaie autre chose.` };
  if (q.c ? chercherPays(texte, true).length : chercherCapitale(texte, true).length) return { non: q.c ? 'C\'est un pays : il faut une capitale.' : 'C\'est une capitale : il faut un pays.' };
  return { non: `Je ne connais pas ${q.c ? 'cette capitale' : 'ce pays'}. Vérifie l'orthographe.` };
}
function proposer() {
  if (!partie || repondu || enPause || finie || !$('champ').value.trim()) return;
  const { c, non } = chercher($('champ').value);
  if (c) { repondre(c); return; }
  $('retour').textContent = non || ''; viser(); $('champ').select();
}

const qualifier = (p) => (p >= PERLE ? 'Perle rare' : p >= 65 ? 'Réponse rare' : p >= 35 ? 'Bien vu' : 'Réponse évidente');

// c : code du pays, ou null pour « Je passe » et le temps écoulé
function repondre(c, tempsEcoule = false) {
  if (repondu || enPause || finie) return;
  figer(); repondu = true; bloquer(500); $('champ').blur();
  const id = partie.questions[partie.i]; const q = QUESTIONS[id]; const l = codes(q); const p = c ? points(q, c) : 0;
  partie.reponses = [...partie.reponses, { c, p }];
  sauvegarde.vues[id] = (sauvegarde.vues[id] || 0) + 1;
  if (c) delete sauvegarde.erreurs[id]; else sauvegarde.erreurs[id] = 1;
  if (p >= PERLE) sauvegarde.perles[id] = c;
  partie.i++; partie.reste = TEMPS; enregistrer();

  $('sablier').classList.add('cache');
  $('total').textContent = `${somme(partie)} points`;
  const gros = document.createElement('strong'); gros.textContent = c ? `+${p} points` : '0 point';
  const discutable = c && !l.includes(c);
  $('points').replaceChildren(gros, c ? `${discutable ? 'Acceptée, même si ça se discute ou si c\'est un autre nom' : qualifier(p)} : ${nom(q, c)}${q.c ? ` (${pays.get(c).fr})` : ''}` : tempsEcoule ? 'Temps écoulé.' : 'Tu as passé.');
  $('toutes-titre').textContent = `Les ${l.length} réponses, de la plus rare à la plus évidente :`;
  $('toutes').replaceChildren(...[...l].reverse().map((x) => {
    const li = document.createElement('li'); if (x === c) li.className = 'moi';
    const b = document.createElement('b'); b.textContent = points(q, x);
    const s = document.createElement('span'); s.textContent = nom(q, x);
    if (q.c) { const m = document.createElement('small'); m.textContent = ` ${pays.get(x).fr}`; s.append(m); }
    li.append(b, s); return li;
  }));
  $('suite').textContent = partie.i === partie.questions.length ? 'Voir mon score' : 'Suite';
  $('saisie').hidden = true; $('resultat').hidden = false; $('toutes').scrollTop = 0;
}

$('champ').addEventListener('input', () => { $('retour').textContent = ''; });
$('valider').onclick = proposer;
$('passe').onclick = () => repondre(null);
$('suite').onclick = () => { if (repondu && !enPause) demander(); };
// Toucher « Valider » ne doit pas fermer le clavier du téléphone : la réponse est peut-être à corriger.
$('valider').addEventListener('mousedown', (e) => e.preventDefault());

addEventListener('keydown', (e) => {
  if (!partie || finie || enPause || e.repeat || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLButtonElement) return;
  if (e.key === 'Enter') {
    e.preventDefault();
    if (!repondu) proposer(); else if (performance.now() >= bloque) demander();
  } else if (e.key.length === 1 && !repondu && document.activeElement !== $('champ')) viser();
});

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

/* ---------- Pause et fin ---------- */

function mettreEnPause(titre = 'Pause') {
  if (!partie || finie || enPause) return;
  figer(); enPause = true; enregistrer(); $('champ').blur();
  const debut = titre !== 'Pause';
  $('panneau-titre').textContent = titre; $('reprendre').textContent = debut ? 'Commencer' : 'Reprendre';
  $('panneau-texte').textContent = debut ? `${nomPartie(partie.id)} : ${NB} questions${partie.chrono ? ', 25 secondes chacune' : ''}. Donne la réponse la plus rare possible.`
    : `${nomPartie(partie.id)}, ${score(partie.i, partie.questions.length)}. ${partie.chrono ? 'Le temps est arrêté et ta' : 'Ta'} partie est gardée, même si tu fermes l'appli.`;
  $('panneau').hidden = false;
  $('reprendre').focus({ preventScroll: true });
}
$('pause').onclick = () => mettreEnPause();
$('reprendre').onclick = () => {
  enPause = false; $('panneau').hidden = true; bloquer(300);
  if (repondu) return; // les réponses restent affichées jusqu'à « Suite »
  depuis = performance.now(); viser();
};
$('quitter').onclick = afficherMenu;
$('abandonner').onclick = () => {
  if (partie.i) { terminer(); return; }
  figer(); delete sauvegarde.parties[partie.id]; partie = null; enregistrer(); afficherMenu();
};

function terminer() {
  figer(); finie = true; enPause = false; bloquer(500); $('champ').blur();
  const { id, i, questions, reponses } = partie; const total = somme(partie); const complet = i === questions.length;
  delete sauvegarde.parties[id];
  $('panneau').hidden = true; $('pause').hidden = true; $('total').hidden = true;
  $('compteur').textContent = nomPartie(id);
  let commentaire;
  if (!complet) commentaire = `Partie arrêtée après ${i} sur ${questions.length} : elle ne compte pas pour ton record.`;
  else if (id === 'erreurs') commentaire = 'Une question quitte cette liste dès que tu trouves une réponse.';
  else {
    const ancien = sauvegarde.records[id];
    if (ancien == null || total > ancien) {
      sauvegarde.records[id] = total;
      commentaire = ancien == null ? 'Premier record enregistré.' : `Nouveau record ! Avant : ${ancien}.`;
    } else commentaire = `Ton record : ${score(ancien, NB * 100)}.`;
  }
  const perles = reponses.filter((r) => r.p >= PERLE).length;
  if (perles) commentaire += ` ${perles} ${perles > 1 ? 'perles' : 'perle'} dans cette partie.`;
  const boutons = [];
  const ajouter = (texte, action) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = texte; b.onclick = action; if (boutons.length) b.className = 'discret'; boutons.push(b); };
  if (id !== 'erreurs') ajouter('Rejouer', () => jouer(id));
  if (Object.keys(sauvegarde.erreurs).length) ajouter('Rejouer mes erreurs', () => { delete sauvegarde.parties.erreurs; jouer('erreurs'); });
  ajouter('Tous les thèmes', afficherMenu);
  enregistrer();
  $('score').textContent = `${score(total, i * 100)} points`; $('commentaire').textContent = commentaire;
  $('fin-boutons').replaceChildren(...boutons);
  $('bilan').replaceChildren(...reponses.map(({ c, p }, k) => {
    const q = QUESTIONS[questions[k]]; const li = document.createElement('li'); const perle = codes(q).at(-1);
    const t = document.createElement('span'); t.textContent = q.q;
    const b = document.createElement('b'); b.textContent = p;
    const s = document.createElement('small'); s.textContent = `${c ? `Ta réponse : ${nom(q, c)}` : 'Pas de réponse'}. ${c === perle ? 'C\'était la plus rare.' : `La plus rare : ${nom(q, perle)}.`}`;
    li.append(t, b, s); return li;
  }));
  $('quiz').hidden = true; $('fin').hidden = false; $('fin').scrollTop = 0;
}

document.addEventListener('visibilitychange', () => { if (document.hidden) mettreEnPause(); });
addEventListener('pagehide', () => mettreEnPause());

afficherMenu();
if (location.hash === '#hasard') {
  history.replaceState(null, '', location.pathname);
  jouer(identifiant('melange')); mettreEnPause('C\'est parti ?');
}
