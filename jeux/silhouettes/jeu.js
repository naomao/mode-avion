import { CONTINENTS, REGIONS } from '../../donnees/pays.js';
import { lire, ecrire } from '../../commun/sauvegarde.js';
import { TERRAINS, pays, score, duree } from '../../commun/terrains.js';
import { trouver, chercherPays } from '../../donnees/noms.js';
import { SILHOUETTES, MINUSCULES } from '../../donnees/silhouettes.js';
import { silhouette, situation } from './dessins.js';

const MAX = 20;
const $ = (id) => document.getElementById(id);

const MODES = {
  forme: { nom: 'La forme', texte: 'Le pays tout seul, le nord en haut.' },
  decor: { nom: 'Avec ses voisins', texte: 'Le pays à sa place sur la carte. Pour apprendre à les situer.' },
  trouver: { nom: 'Trouve la forme', texte: 'Un nom, quatre formes.' },
  tournee: { nom: 'Tournée', texte: 'La forme est penchée ou à l\'envers. Plus dur.' },
};

// Les tout petits pays ont leur propre terrain : ailleurs, ils gâcheraient la partie.
const LIEUX = new Map([...TERRAINS].map(([id, t]) => [id, { nom: t.nom, codes: t.codes.filter((c) => SILHOUETTES[c] && !MINUSCULES.includes(c)) }]));
LIEUX.set('petits', { nom: 'Très petits pays', codes: MINUSCULES });
const ENDROITS = ['monde', ...Object.keys(CONTINENTS), 'petits'];
const continentDe = (id) => REGIONS[id]?.continent || id;

// parties et records : « mode:terrain », puis « :taper » et « :tous » ou « :subite » selon les réglages → partie ou record. erreurs : « mode:code » → nombre de fois à retrouver
const sauvegarde = { parties: {}, records: {}, erreurs: {}, terrain: 'monde', taper: false, longueur: 'courte', chrono: false, ...lire('silhouettes', {}) };
// partie : id, questions, i (question en cours), rates (numéros des questions ratées), taper, ms, sansChrono
// question : m (mode), c (code du pays), choix (codes), a (angle)
let partie = null;
let finie = false; let enPause = false; let depuis = 0; let repondu = false;
let attente = 0;

// Un toucher en trop, juste après une réponse ou un changement d'écran, ne doit rien valider.
let bloque = 0;
const bloquer = (ms) => { bloque = performance.now() + ms; };
$('jeu').addEventListener('click', (e) => {
  if (performance.now() < bloque && !e.target.closest('#pause, #panneau')) { e.stopPropagation(); e.preventDefault(); bloque = Math.max(bloque, performance.now() + 350); } // des touchers en rafale restent tous ignorés
}, true);

const nom = (code) => pays.get(code).fr;
const mode = (id) => id.split(':')[0];
const terrain = (id) => id.split(':')[1];
const options = (id) => id.split(':').slice(2);
const estSubite = (id) => options(id).includes('subite');
// Dans une petite région, « 20 pays » et « Tous » sont la même partie.
const longueur = () => (sauvegarde.longueur === 'tous' && LIEUX.get(sauvegarde.terrain).codes.length <= MAX ? 'courte' : sauvegarde.longueur);
const identifiant = (m) => [m, sauvegarde.terrain, sauvegarde.taper && 'taper', longueur() !== 'courte' && longueur()].filter(Boolean).join(':');
const nomPartie = (id) => (id === 'erreurs' ? 'Mes erreurs'
  : [MODES[mode(id)].nom, LIEUX.get(terrain(id)).nom, options(id).includes('tous') && 'tous', estSubite(id) && 'mort subite', options(id).includes('taper') && 'au clavier'].filter(Boolean).join(', '));

function melanger(liste) {
  const m = [...liste];
  for (let i = m.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [m[i], m[j]] = [m[j], m[i]]; }
  return m;
}
const unParmi = (liste) => liste[Math.floor(Math.random() * liste.length)];

/* ---------- Fabriquer les questions ---------- */

function fabriquer(m, c, taper) {
  if (taper && m === 'trouver') m = 'forme'; // rien à taper quand le nom est donné
  const { p, v } = SILHOUETTES[c]; const mots = (t) => (t ? t.split(' ') : []);
  // Avec le décor, le piège est de confondre avec un voisin ; sinon, avec une forme qui ressemble.
  const region = LIEUX.get(MINUSCULES.includes(c) ? 'petits' : pays.get(c).region).codes;
  const proches = m === 'decor' ? [...new Set([...melanger(mots(v).filter((x) => SILHOUETTES[x])), ...melanger(region), ...mots(p)])].filter((x) => x !== c).slice(0, 5) : mots(p).slice(0, 6);
  const q = { m, c, choix: melanger([c, ...melanger(proches).slice(0, 3)]) };
  if (m === 'tournee') q.a = 50 + Math.floor(Math.random() * 261); // jamais presque droite
  return q;
}

function nouvelle(id) {
  const taper = id === 'erreurs' ? sauvegarde.taper : options(id).includes('taper');
  let questions;
  if (id === 'erreurs') {
    questions = Object.keys(sauvegarde.erreurs).sort((a, b) => sauvegarde.erreurs[b] - sauvegarde.erreurs[a]).slice(0, MAX)
      .map((e) => { const [m, c] = e.split(':'); return fabriquer(m, c, taper); });
    questions = melanger(questions);
  } else {
    questions = melanger(LIEUX.get(terrain(id)).codes).map((c) => fabriquer(mode(id), c, taper)).slice(0, options(id).includes('tous') || estSubite(id) ? Infinity : MAX);
  }
  return { id, questions, i: 0, rates: [], taper, ms: 0, sansChrono: !sauvegarde.chrono };
}

/* ---------- Sauvegarde ---------- */

const ecoule = () => partie.ms + (depuis ? performance.now() - depuis : 0);

function enregistrer() {
  if (partie && !finie) sauvegarde.parties[partie.id] = { ...partie, ms: Math.round(ecoule()), date: Date.now() };
  if (!ecrire('silhouettes', sauvegarde)) $('retour').textContent = 'Sauvegarde impossible sur cet appareil';
  const parfaits = Object.values(sauvegarde.records).filter((r) => r.n === r.total).length;
  const nb = Object.keys(sauvegarde.records).length;
  const complet = [['forme:monde:taper:tous', 'Tous au clavier'], ['forme:monde:tous', 'Tous']].filter(([id]) => sauvegarde.records[id]).map(([id, t]) => `${t} ${score(sauvegarde.records[id].n, sauvegarde.records[id].total)}`);
  const enCours = Object.values(sauvegarde.parties).sort((a, b) => b.date - a.date)[0];
  ecrire('resume:silhouettes', {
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
const direRecord = (r, id) => (estSubite(id) && r.n < r.total ? `Record ${r.n} d'affilée` : `${r.n === r.total ? '✓ ' : ''}Record ${score(r.n, r.total)}${r.ms != null ? ` en ${duree(r.ms)}` : ''}`);
const direCours = (p) => p && `En cours, ${score(p.i, p.questions.length)}`;

function puces(id, reglage, choix, actuel = sauvegarde[reglage]) {
  $(id).replaceChildren(...choix.map(([valeur, texte], i) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = texte;
    b.setAttribute('aria-pressed', String(valeur === actuel));
    b.onclick = () => { sauvegarde[reglage] = valeur; enregistrer(); afficherMenu(); $(id).children[i].focus({ preventScroll: true }); };
    return b;
  }));
}

function afficherMenu() {
  if (partie) { arreter(); enregistrer(); }
  partie = null;
  $('chrono-oui').checked = sauvegarde.chrono;
  const ici = continentDe(sauvegarde.terrain);
  puces('terrains', 'terrain', ENDROITS.map((t) => [t, LIEUX.get(t).nom]), ici);
  // Les régions du continent choisi. Toucher de nouveau le continent le reprend en entier.
  const regions = Object.keys(REGIONS).filter((r) => REGIONS[r].continent === ici);
  puces('regions', 'terrain', regions.length > 1 ? regions.map((r) => [r, LIEUX.get(r).nom]) : []);
  puces('reponse', 'taper', [[false, 'Je touche'], [true, 'Je tape']]);
  puces('longueur', 'longueur', [['courte', `${MAX} pays`], ['tous', 'Tous'], ['subite', 'Mort subite']]);
  const { nom: lieu, codes } = LIEUX.get(sauvegarde.terrain);
  $('longueur-texte').textContent = `${lieu} : ${codes.length} pays.${sauvegarde.longueur === 'subite' ? ' À la première erreur, c\'est fini. Le record est ta plus longue série.' : ''}`;
  $('modes').replaceChildren(...Object.entries(MODES).filter(([m]) => !(sauvegarde.taper && m === 'trouver')).map(([m, { nom: titre, texte }]) => {
    const id = identifiant(m); const cours = sauvegarde.parties[id]; const record = sauvegarde.records[id];
    return tuile(titre, [texte, cours ? direCours(cours) : record && direRecord(record, id)], () => jouer(id), cours);
  }));
  const n = Object.keys(sauvegarde.erreurs).length; const reprise = sauvegarde.parties.erreurs;
  $('erreurs').replaceChildren();
  if (n || reprise) {
    const h = document.createElement('h2'); h.textContent = 'Rejouer mes erreurs';
    const t = reprise ? tuile('Reprendre mes erreurs', [direCours(reprise)], () => jouer('erreurs'), true)
      : tuile(`${Math.min(n, MAX)} ${n > 1 ? 'formes' : 'forme'} à revoir`, [n > MAX ? `Les plus ratés d'abord, sur ${n}` : 'Tous les modes mélangés'], () => jouer('erreurs'));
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

/* ---------- Questions ---------- */

const montrerDessin = (html) => { $('vue').innerHTML = html; };
const place = (code) => situation(code, 4, 1400, `${nom(code)} sur la carte`);

function demander() {
  clearTimeout(attente); attente = 0; repondu = false; bloquer(500);
  if (partie.i >= partie.questions.length || (estSubite(partie.id) && partie.rates.length)) { terminer(); return; }
  const q = partie.questions[partie.i]; const images = q.m === 'trouver';
  $('quiz').classList.toggle('images', images);
  $('compteur').textContent = estSubite(partie.id) ? `Série : ${partie.i}` : score(partie.i + 1, partie.questions.length);
  $('demande').textContent = { forme: 'Quel pays a cette forme ?', tournee: 'Quel pays, une fois remis droit ?', decor: 'Quel est le pays en jaune ?', trouver: `Trouve la forme : ${nom(q.c)}` }[q.m];
  $('champ').value = ''; $('passe').hidden = !partie.taper;
  $('retour').textContent = ''; $('vrai').replaceChildren(); $('suite').classList.add('cache');
  $('reponses').replaceChildren(...(partie.taper ? [] : q.choix).map((c, i) => {
    const b = document.createElement('button'); b.className = 'choix'; b.dataset.code = c; b.type = 'button'; b.onclick = () => repondre(c);
    if (!images) { b.textContent = nom(c); return b; }
    // La place du nom est gardée, mais il n'apparaît qu'après la réponse.
    b.innerHTML = silhouette(c); b.setAttribute('aria-label', `Forme ${i + 1}`);
    const legende = document.createElement('span'); legende.textContent = nom(c); legende.className = 'cache';
    b.append(legende); return b;
  }));
  if (images) $('vue').replaceChildren();
  else montrerDessin(q.m === 'decor' ? situation(q.c, 2.6, 260, 'Pays à deviner, en jaune') : silhouette(q.c, q.a));
}

function voisins(code) {
  const v = SILHOUETTES[code].v; if (!v) return 'Aucun pays voisin par la terre.';
  const noms = v.split(' ').map(nom); const autres = noms.length - 6;
  return `${noms.length > 1 ? 'Ses voisins' : 'Son seul voisin'} : ${autres > 1 ? `${noms.slice(0, 6).join(', ')} et ${autres} autres` : noms.join(', ')}.`;
}

// choisi : code du pays, ou null pour « Je passe »
function repondre(choisi) {
  if (repondu || enPause || finie) return;
  repondu = true; bloquer(250); $('passe').hidden = true;
  const q = partie.questions[partie.i]; const juste = choisi === q.c;
  if (!juste) partie.rates = [...partie.rates, partie.i];
  const { erreurs } = sauvegarde; const cle = `${q.m}:${q.c}`;
  if (!juste) erreurs[cle] = Math.min(4, (erreurs[cle] || 1) + 1);
  else if (erreurs[cle] && --erreurs[cle] <= 0) delete erreurs[cle];
  partie.i++;
  enregistrer();
  for (const b of $('reponses').children) {
    b.setAttribute('aria-disabled', 'true');
    const legende = b.querySelector('.cache'); if (legende) { legende.classList.remove('cache'); b.removeAttribute('aria-label'); }
    const signe = (s) => (b.lastElementChild || b).prepend(s);
    if (b.dataset.code === q.c) { b.classList.add('bon'); signe('✓ '); } else if (b.dataset.code === choisi) { b.classList.add('faux'); signe('✗ '); }
  }
  // Le pays reprend sa place sur la carte : c'est là qu'on apprend où il est.
  if (q.m === 'trouver') $('vrai').innerHTML = place(q.c); else montrerDessin(place(q.c));
  if (juste) {
    $('retour').textContent = `✓ ${nom(q.c)}`;
    attente = setTimeout(demander, 1100);
  } else {
    $('retour').textContent = `C'était : ${nom(q.c)}. ${voisins(q.c)}`;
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
    if (attente) { clearTimeout(attente); attente = setTimeout(demander, 1100); }
    return;
  }
  const p = trouver($('champ').value);
  if (p && p.code === partie.questions[partie.i].c) repondre(p.code); else $('retour').textContent = '';
});
function proposer() {
  const texte = $('champ').value.trim(); if (!texte) return;
  // Une petite faute dans le bon nom est pardonnée ; un nom inconnu ne coûte rien.
  const bon = chercherPays(texte, true).find((c) => c === partie.questions[partie.i].c);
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
  clearTimeout(attente); attente = 0;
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
  const { id, i, questions, rates } = partie; const points = i - rates.length; const subite = estSubite(id); const serie = i - rates.length;
  const complet = i === questions.length || subite; // en mort subite, toute série compte
  const ms = partie.sansChrono ? null : Math.round(partie.ms); const total = questions.length;
  $('panneau').hidden = true; $('pause').hidden = true; $('chrono').hidden = true;
  $('compteur').textContent = nomPartie(id);
  delete sauvegarde.parties[id];
  const avecTemps = (r) => `${subite ? `${r.n} d'affilée` : score(r.n, r.total)}${r.ms != null ? ` en ${duree(r.ms)}` : ''}`;
  let entete = `${i === questions.length && !rates.length ? 'Sans faute ! ' : ''}${score(points, i)}`;
  if (subite && serie < questions.length) entete = `Série de ${serie}`;
  if (ms != null && complet) entete += `, en ${duree(ms)}`;
  let commentaire;
  if (!complet) commentaire = `Partie arrêtée après ${i} sur ${questions.length} : elle ne compte pas pour ton record.`;
  else if (id === 'erreurs') commentaire = 'Une forme quitte tes erreurs quand tu l\'as assez retrouvée.';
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
    const d = document.createElement('small'); d.textContent = REGIONS[pays.get(q.c).region].nom;
    li.innerHTML = silhouette(q.c); li.append(n, d); return li;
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
