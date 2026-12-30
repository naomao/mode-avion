import { lire, ecrire } from '../../commun/sauvegarde.js';
import { duree } from '../../commun/temps.js';
import { FORMES, NIVEAUX, fabriquer } from './moteur.js';

const $ = (id) => document.getElementById(id);
const NEUF = [1, 2, 3, 4, 5, 6, 7, 8, 9];

// parties et records : « variante:niveau » → partie ou record { n : grilles finies, ms : meilleur temps }
const sauvegarde = { parties: {}, records: {}, dernier: 'classique:facile', chrono: false, ...lire('sudoku', {}) };
// partie : id, donnee et solution (81 chiffres, 0 = vide), valeurs, notes (un bit par chiffre),
// histoire (pour annuler), choisie (case), noter, aide (« Vérifier » utilisé ou solution déjà vue), ms, sansChrono
let partie = null;
let finie = false; let enPause = false; let depuis = 0;
let faux = new Set(); // cases signalées par « Vérifier »

// Un toucher en trop, juste après un changement d'écran, ne doit rien valider.
let bloque = 0;
const bloquer = (ms) => { bloque = performance.now() + ms; };
$('jeu').addEventListener('click', (e) => {
  if (performance.now() < bloque && !e.target.closest('#pause, #panneau')) { e.stopPropagation(); e.preventDefault(); bloque = Math.max(bloque, performance.now() + 350); }
}, true);

const forme = () => FORMES[partie.id.split(':')[0]];
const niveau = (id) => id.split(':')[1];
const nomPartie = (id) => NIVEAUX[niveau(id)].nom;
const vides = (p) => [...p.donnee].filter((n) => n === '0').length;
const remplies = (p) => p.valeurs.filter((n, i) => n && p.donnee[i] === '0').length;
const grilles = (n) => `${n} ${n > 1 ? 'grilles finies' : 'grille finie'}`;

function nouvelle(id, base = fabriquer(...id.split(':'))) {
  return { id, donnee: base.donnee, solution: base.solution, valeurs: [...base.donnee].map(Number), notes: Array(81).fill(0), histoire: [], choisie: null, noter: false, aide: false, ms: 0, sansChrono: !sauvegarde.chrono };
}

/* ---------- Sauvegarde ---------- */

const ecoule = () => partie.ms + (depuis ? performance.now() - depuis : 0);

function enregistrer() {
  if (partie && !finie) sauvegarde.parties[partie.id] = { ...partie, ms: Math.round(ecoule()), date: Date.now() };
  if (!ecrire('sudoku', sauvegarde)) $('info').textContent = 'Sauvegarde impossible sur cet appareil';
  const total = Object.values(sauvegarde.records).reduce((s, r) => s + r.n, 0);
  const temps = Object.keys(NIVEAUX).reverse().map((n) => [n, sauvegarde.records[`classique:${n}`]]).find(([, r]) => r?.ms != null);
  const enCours = Object.values(sauvegarde.parties).sort((a, b) => b.date - a.date)[0];
  ecrire('resume:sudoku', {
    record: total ? `${grilles(total)}${temps ? ` · ${NIVEAUX[temps[0]].nom} en ${duree(temps[1].ms)}` : ''}` : '',
    enCours: enCours ? `${nomPartie(enCours.id)}, ${remplies(enCours)} / ${vides(enCours)}` : '',
  });
}

/* ---------- Menu ---------- */

const TEXTES = {
  facile: 'Beaucoup de chiffres donnés. Regarder les blocs suffit.',
  moyen: 'Il faut aussi croiser les lignes et les colonnes.',
  difficile: 'Les notes deviennent utiles : paires, triplets.',
  expert: 'Techniques avancées, comme le X-wing.',
};

function afficherMenu() {
  if (partie) { arreter(); enregistrer(); }
  partie = null;
  $('chrono-oui').checked = sauvegarde.chrono;
  $('niveaux').replaceChildren(...Object.entries(NIVEAUX).map(([n, { nom }]) => {
    const id = `classique:${n}`; const cours = sauvegarde.parties[id]; const r = sauvegarde.records[id];
    const b = document.createElement('button'); b.type = 'button'; b.className = `tuile ${cours ? 'en-cours' : ''}`;
    const lignes = [TEXTES[n], r && `✓ ${grilles(r.n)}${r.ms != null ? `, record ${duree(r.ms)}` : ''}`, cours && `En cours, ${remplies(cours)} / ${vides(cours)}`];
    b.append(nom, ...lignes.filter(Boolean).map((t) => { const s = document.createElement('small'); s.textContent = t; return s; }));
    b.onclick = () => jouer(id); return b;
  }));
  montrer('menu');
}

function montrer(ecran) {
  for (const id of ['menu', 'jeu']) $(id).hidden = id !== ecran;
  document.body.classList.toggle('en-jeu', ecran === 'jeu');
}

function jouer(id, base) {
  arreter();
  const reprise = !base && sauvegarde.parties[id];
  partie = reprise ? { ...reprise } : nouvelle(id, base);
  if (base) partie.aide = true; // même grille qu'avant : le temps ne serait pas comparable
  if (!sauvegarde.chrono) partie.sansChrono = true;
  sauvegarde.dernier = id; finie = false; enPause = false; faux = new Set(); confirmation = 0;
  $('panneau').hidden = true; $('pause').hidden = false; $('fin').hidden = true; $('saisie').hidden = false;
  $('chrono').hidden = partie.sansChrono;
  montrer('jeu'); scrollTo(0, 0); bloquer(400);
  depuis = performance.now(); afficherChrono();
  dire(reprise ? '' : 'Touche une case, puis un chiffre.');
  dessiner(); enregistrer();
}

/* ---------- La grille ---------- */

const cases = Array.from({ length: 81 }, (_, i) => {
  const b = document.createElement('button'); b.type = 'button'; b.tabIndex = -1; b.onclick = () => choisir(i); return b;
});
$('grille').append(...cases);
const touches = NEUF.map((n) => {
  const b = document.createElement('button'); b.type = 'button'; b.onclick = () => ecrireChiffre(n); return b;
});
const effacer = document.createElement('button'); effacer.type = 'button'; effacer.className = 'effacer'; effacer.textContent = 'Effacer'; effacer.onclick = () => vider();
$('touches').append(...touches, effacer);

const dire = (texte) => { $('info').textContent = texte; };

function dessiner() {
  const { valeurs, notes, donnee, solution, choisie } = partie; const { blocs, voisines, estVoisine } = forme();
  const bloc = []; blocs.forEach((g, k) => g.forEach((i) => { bloc[i] = k; }));
  const vu = choisie === null || finie ? 0 : valeurs[choisie];
  cases.forEach((b, i) => {
    const l = Math.floor(i / 9); const c = i % 9; const n = valeurs[i]; const revelee = finie && partie.abandon && n !== Number(solution[i]);
    const double = n && voisines[i].some((j) => valeurs[j] === n);
    const enErreur = !revelee && (faux.has(i) || double);
    const etats = {
      droite: c < 8 && bloc[i] !== bloc[i + 1], bas: l < 8 && bloc[i] !== bloc[i + 9], 'bord-d': c === 8, 'bord-b': l === 8,
      donnee: donnee[i] !== '0', liee: !finie && choisie !== null && estVoisine[choisie].has(i), meme: vu && n === vu, faux: enErreur, choisie: !finie && i === choisie, revelee,
    };
    b.className = Object.keys(etats).filter((k) => etats[k]).join(' ');
    const texte = revelee ? solution[i] : n || '';
    b.replaceChildren(String(texte));
    const petites = NEUF.filter((k) => notes[i] & (1 << (k - 1)));
    if (!texte && petites.length) {
      const g = document.createElement('span'); g.className = 'notes';
      g.append(...NEUF.map((k) => { const s = document.createElement('span'); if (petites.includes(k)) s.textContent = k; if (k === vu) s.className = 'vise'; return s; }));
      b.replaceChildren(g);
    }
    b.setAttribute('aria-label', `Ligne ${l + 1}, colonne ${c + 1} : ${texte || (petites.length ? `notes ${petites.join(', ')}` : 'vide')}${enErreur ? ', à revoir' : ''}`);
  });
  touches.forEach((b, k) => {
    const reste = 9 - valeurs.filter((n) => n === k + 1).length; const petit = document.createElement('small');
    petit.textContent = reste > 0 ? `reste ${reste}` : '✓'; b.replaceChildren(String(k + 1), petit);
    b.classList.toggle('complet', reste <= 0); b.setAttribute('aria-label', `${k + 1}, ${reste > 0 ? `reste ${reste}` : 'tous placés'}`);
  });
  $('saisie').classList.toggle('en-notes', partie.noter);
  $('noter').setAttribute('aria-pressed', String(partie.noter)); $('noter').textContent = partie.noter ? 'Notes : oui' : 'Notes';
  $('annuler').disabled = !partie.histoire.length;
  $('compteur').textContent = finie ? nomPartie(partie.id) : `${nomPartie(partie.id)} · ${remplies(partie)} / ${vides(partie)}`;
}

const actif = () => partie && !enPause && !finie;

function choisir(i) {
  if (!actif()) return;
  partie.choisie = i; dire(''); dessiner();
}

// Change des cases en gardant leur état d'avant, pour « Annuler ».
function modifier(changements) {
  partie.histoire = [...partie.histoire, changements.map(([i]) => [i, partie.valeurs[i], partie.notes[i]])].slice(-500);
  appliquer(changements);
}
function appliquer(changements) {
  for (const [i, v, n] of changements) { partie.valeurs[i] = v; partie.notes[i] = n; faux.delete(i); }
  confirmation = 0; dire(''); dessiner(); enregistrer();
}

let dernierToucher = { n: 0, i: -1, t: 0 };
function ecrireChiffre(n) {
  if (!actif()) return;
  const i = partie.choisie;
  if (i === null) { dire('Touche d\'abord une case.'); return; }
  if (partie.donnee[i] !== '0') { dire('Ce chiffre fait partie de la grille de départ.'); return; }
  const m = 1 << (n - 1); const t = performance.now();
  if (partie.noter) {
    if (partie.valeurs[i]) { dire('Efface d\'abord le chiffre de cette case.'); return; }
    // Un double toucher involontaire ne doit pas retirer la note qu'on vient de mettre.
    const encore = dernierToucher.n === n && dernierToucher.i === i && t - dernierToucher.t < 350;
    dernierToucher = { n, i, t };
    if (!encore) modifier([[i, 0, partie.notes[i] ^ m]]);
    return;
  }
  if (partie.valeurs[i] === n) return; // retoucher le même chiffre ne l'efface pas
  // Le chiffre posé disparaît des notes de sa ligne, de sa colonne et de son bloc.
  modifier([[i, n, 0], ...forme().voisines[i].filter((j) => partie.notes[j] & m).map((j) => [j, partie.valeurs[j], partie.notes[j] & ~m])]);
  if (partie.valeurs.includes(0)) return;
  if (partie.valeurs.join('') === partie.solution) terminer();
  else dire('La grille est pleine, mais il reste une erreur. « Vérifier » te la montre.');
}

function vider() {
  if (!actif()) return;
  const i = partie.choisie;
  if (i === null) { dire('Touche d\'abord une case.'); return; }
  if (partie.donnee[i] !== '0') { dire('Ce chiffre fait partie de la grille de départ.'); return; }
  if (partie.valeurs[i] || partie.notes[i]) modifier([[i, 0, 0]]);
}

function annuler() {
  if (!actif() || !partie.histoire.length) return;
  const avant = partie.histoire.at(-1); partie.histoire = partie.histoire.slice(0, -1);
  partie.choisie = avant[0][0]; appliquer(avant);
}

function changerNotes() {
  if (!actif()) return;
  partie.noter = !partie.noter; dire(partie.noter ? 'Les chiffres s\'écrivent en petit, comme pense-bête.' : ''); dessiner(); enregistrer();
}

let confirmation = 0;
function verifier() {
  if (!actif()) return;
  if (!partie.sansChrono && !partie.aide) {
    if (!confirmation) { confirmation = performance.now(); dire('Cette grille ne comptera plus pour ton meilleur temps. Touche encore « Vérifier » si tu es d\'accord.'); return; }
    if (performance.now() - confirmation < 600) return;
  }
  confirmation = 0; partie.aide = true;
  faux = new Set(partie.valeurs.map((n, i) => (n && n !== Number(partie.solution[i]) ? i : -1)).filter((i) => i >= 0));
  dessiner(); enregistrer();
  dire(faux.size ? `${faux.size} ${faux.size > 1 ? 'chiffres faux, soulignés' : 'chiffre faux, souligné'} dans la grille.` : 'Tout est juste jusqu\'ici.');
}

$('noter').onclick = changerNotes; $('annuler').onclick = annuler; $('verifier').onclick = verifier;

// Clavier du Mac : flèches, chiffres, N pour les notes, retour arrière, Cmd Z.
const FLECHES = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
addEventListener('keydown', (e) => {
  if (!actif() || e.altKey) return;
  if (e.metaKey || e.ctrlKey) { if (e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); annuler(); } return; }
  // Sur un clavier français, les chiffres du haut demandent Maj : on regarde la touche elle-même.
  const n = /^[1-9]$/.test(e.key) ? Number(e.key) : Number(e.code.match(/^Digit([1-9])$/)?.[1]);
  if (FLECHES[e.key]) {
    e.preventDefault(); const [dl, dc] = FLECHES[e.key]; const i = partie.choisie ?? 40; const borne = (x) => Math.min(8, Math.max(0, x));
    choisir(partie.choisie === null ? i : borne(Math.floor(i / 9) + dl) * 9 + borne(i % 9 + dc));
  } else if (e.repeat) { /* une touche gardée enfoncée ne compte qu'une fois */ } else if (n) { e.preventDefault(); ecrireChiffre(n); } else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); vider(); } else if (e.key.toLowerCase() === 'n') changerNotes();
});

/* ---------- Chronomètre, pause, fin ---------- */

function afficherChrono() { $('chrono').textContent = duree(ecoule()); }
function arreter() {
  if (depuis && partie) partie.ms = ecoule();
  depuis = 0;
}
setInterval(() => { if (partie && depuis) afficherChrono(); }, 1000);

function mettreEnPause() {
  if (!actif()) return;
  arreter(); enPause = true; enregistrer();
  $('panneau-texte').textContent = `${nomPartie(partie.id)}, ${remplies(partie)} / ${vides(partie)}. Ta grille est gardée, même si tu fermes l'appli.`;
  $('panneau').hidden = false; $('reprendre').focus({ preventScroll: true });
}
$('pause').onclick = mettreEnPause;
$('reprendre').onclick = () => { enPause = false; $('panneau').hidden = true; depuis = performance.now(); bloquer(300); };
$('quitter').onclick = afficherMenu;
$('abandonner').onclick = () => {
  if (remplies(partie)) { partie.abandon = true; terminer(); return; }
  arreter(); delete sauvegarde.parties[partie.id]; partie = null; enregistrer(); afficherMenu();
};

function terminer() {
  arreter(); finie = true; enPause = false; bloquer(700);
  const { id, donnee, solution, abandon, aide } = partie; const ms = partie.sansChrono ? null : Math.round(partie.ms);
  delete sauvegarde.parties[id];
  let titre = 'Grille terminée !'; let commentaire;
  if (abandon) {
    const manque = partie.valeurs.filter((n, i) => n !== Number(solution[i])).length;
    titre = 'La solution';
    commentaire = `En italique, ${manque > 1 ? `les ${manque} chiffres qui te manquaient` : 'le chiffre qui te manquait'}.`;
  } else {
    if (ms != null) titre = `Terminée en ${duree(ms)}`;
    const ancien = sauvegarde.records[id] || { n: 0, ms: null }; const mieux = ms != null && !aide && (ancien.ms == null || ms < ancien.ms);
    sauvegarde.records[id] = { n: ancien.n + 1, ms: mieux ? ms : ancien.ms };
    commentaire = `${grilles(ancien.n + 1)} en ${nomPartie(id)}.`;
    if (mieux) commentaire += ancien.ms != null ? ` Nouveau record ! Avant : ${duree(ancien.ms)}.` : ' Premier temps enregistré.';
    else if (ancien.ms != null) commentaire += ` Ton record : ${duree(ancien.ms)}.`;
  }
  const bouton = (texte, action, classe = '') => { const b = document.createElement('button'); b.type = 'button'; b.textContent = texte; b.className = classe; b.onclick = action; return b; };
  $('fin-boutons').replaceChildren(bouton('Nouvelle grille', () => jouer(id)),
    ...(abandon ? [bouton('Refaire celle-ci', () => jouer(id, { donnee, solution }), 'discret')] : []), bouton('Tous les niveaux', afficherMenu, 'discret'));
  $('score').textContent = titre; $('commentaire').textContent = commentaire;
  $('panneau').hidden = true; $('pause').hidden = true; $('chrono').hidden = true; $('saisie').hidden = true; $('fin').hidden = false;
  dessiner(); enregistrer();
}

$('chrono-oui').onchange = (e) => { sauvegarde.chrono = e.target.checked; enregistrer(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) mettreEnPause(); });
addEventListener('pagehide', mettreEnPause);

afficherMenu();
if (location.hash === '#hasard') {
  history.replaceState(null, '', location.pathname);
  jouer(sauvegarde.dernier);
}
