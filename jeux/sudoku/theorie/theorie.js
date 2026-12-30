import { lire, ecrire } from '../../../commun/sauvegarde.js';
import { FORMES } from '../moteur.js';
import { LECONS, PARTIES } from './lecons.js';
import { EXERCICES } from './exercices.js';

const $ = (id) => document.getElementById(id);
const NEUF = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const f = FORMES.classique;

// lues : leçons vues jusqu'au bout ; reussis : technique → numéros des exercices trouvés sans voir la réponse
const suivi = { lues: [], reussis: {}, ...lire('sudoku-theorie', {}) };
const faits = (t) => (suivi.reussis[t] || []).length;
const nombre = (t) => EXERCICES[t].length - 1; // le premier sert d'exemple

let t = null; let etape = 0; // leçon affichée
let exo = null; // { n, x, phase : 'motif' | 'cible' | 'case' | 'chiffre' | 'fini', touchees, indice, aide, filtre }

// Un toucher en trop, juste après un changement d'écran, ne doit rien valider.
let bloque = 0;
const bloquer = (ms) => { bloque = performance.now() + ms; };
$('jeu').addEventListener('click', (e) => {
  if (performance.now() < bloque && !e.target.closest('#sortir')) { e.stopPropagation(); e.preventDefault(); }
}, true);

/* ---------- Menu ---------- */

function afficherMenu() {
  t = null; exo = null;
  $('lecons').replaceChildren(...PARTIES.flatMap((nom, k) => {
    const h = document.createElement('h2'); h.textContent = nom;
    const g = document.createElement('div'); g.className = 'grille';
    g.append(...Object.entries(LECONS).filter(([, l]) => l.partie === k).map(([id, l]) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'tuile'; b.onclick = () => ouvrir(id);
      const n = faits(id); const lignes = [l.autre, n ? `${n === nombre(id) ? '✓ ' : ''}${n} / ${nombre(id)} exercices` : suivi.lues.includes(id) && 'Leçon lue'];
      b.append(l.nom, ...lignes.filter(Boolean).map((x) => { const s = document.createElement('small'); s.textContent = x; return s; }));
      return b;
    }));
    return [h, g];
  }));
  $('menu').hidden = false; $('jeu').hidden = true; document.body.classList.remove('en-jeu');
}

/* ---------- Grille ---------- */

const cases = Array.from({ length: 81 }, (_, i) => { const b = document.createElement('button'); b.type = 'button'; b.onclick = () => toucher(i); return b; });
$('grille').append(...cases);

function dessiner(x, m) {
  const v = [...x.v].map(Number); const avecNotes = LECONS[t].partie > 0; const effaces = new Map(x.e || []);
  const dans = (l, i) => Boolean(l && l.includes(i));
  $('grille').classList.toggle('filtre', Boolean(m.filtre));
  cases.forEach((b, i) => {
    const l = Math.floor(i / 9); const c = i % 9;
    const etats = {
      droite: c === 2 || c === 5, bas: l === 2 || l === 5, 'bord-d': c === 8, 'bord-b': l === 8, donnee: v[i],
      liee: dans(m.zone, i), jaune: dans(m.jaune, i), bleu: dans(m.bleu, i), touchee: dans(m.touchees, i),
      perd: m.barre && effaces.has(i) && !dans(m.jaune, i), deduit: m.ecrit && i === x.cases[0],
    };
    b.className = Object.keys(etats).filter((k) => etats[k]).join(' ');
    const n = v[i] || (etats.deduit ? x.d[0] : 0); let dit = n || 'vide';
    b.replaceChildren(n ? String(n) : '');
    if (!n && avecNotes) {
      const possibles = NEUF.filter((d) => !f.voisines[i].some((j) => v[j] === d)); dit = `notes ${possibles.join(', ')}`;
      const g = document.createElement('span'); g.className = 'notes';
      g.append(...NEUF.map((d) => {
        const s = document.createElement('span'); if (!possibles.includes(d)) return s;
        s.textContent = d; const parti = m.barre && effaces.get(i)?.includes(d);
        if (parti) { s.className = 'efface'; dit += `, ${d} effacé`; } else if (dans(m.vise, d)) s.className = 'vise';
        return s;
      }));
      b.replaceChildren(g);
    }
    b.setAttribute('aria-label', `Ligne ${l + 1}, colonne ${c + 1} : ${dit}${etats.jaune ? ', jaune' : ''}${etats.bleu ? ', bleue' : ''}${etats.touchee ? ', choisie' : ''}`);
  });
}

const bouton = (texte, action, discret) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = texte; b.onclick = action; if (discret) b.className = 'discret'; return b; };

/* ---------- Leçon ---------- */

function ouvrir(id) {
  t = id; $('menu').hidden = true; $('jeu').hidden = false; document.body.classList.add('en-jeu'); scrollTo(0, 0);
  montrerEtape(0);
}

function montrerEtape(n) {
  exo = null; etape = n; bloquer(300);
  const l = LECONS[t]; const x = EXERCICES[t][0]; const etapes = l.etapes(x);
  const e = n ? etapes[n - 1] : { t: l.idee, m: {} };
  $('titre').textContent = l.nom; $('avance').textContent = `${n + 1} / ${etapes.length + 1}`;
  $('texte').textContent = e.t; $('touches').hidden = true; $('jeu').classList.remove('a-toucher');
  dessiner(x, e.m);
  const fin = n === etapes.length;
  if (fin && !suivi.lues.includes(t)) { suivi.lues.push(t); ecrire('sudoku-theorie', suivi); }
  $('suite').replaceChildren(n ? bouton('Précédent', () => montrerEtape(n - 1), true) : bouton('Exercices', commencer, true),
    fin ? bouton('À toi !', commencer) : bouton('Suivant', () => montrerEtape(n + 1)));
}

/* ---------- Exercices ---------- */

function commencer() {
  const n = NEUF.find((k) => k <= nombre(t) && !(suivi.reussis[t] || []).includes(k)) || 1;
  exercice(n);
}

function exercice(n) {
  const x = EXERCICES[t][n]; bloquer(400);
  exo = { n, x, phase: LECONS[t].type, touchees: [], indice: 0, aide: false, filtre: 0 };
  $('titre').textContent = LECONS[t].nom; $('avance').textContent = `Exo ${n} / ${nombre(t)}`;
  $('texte').textContent = LECONS[t].demande(x);
  rafraichir();
}

function rafraichir() {
  const { x, phase, touchees, filtre, indice } = exo; const l = LECONS[t]; const fini = phase === 'fini';
  let m;
  if (fini) m = l.etapes(x).at(-1).m;
  else if (phase === 'case') m = { ...l.etapes(x)[indice ? 1 : 0].m, touchees };
  else if (phase === 'chiffre') m = l.etapes(x)[0].m;
  else if (phase === 'cible') m = { ...l.etapes(x)[0].m, zone: [], touchees };
  else m = { touchees };
  if (filtre && !fini) { m.vise = [filtre]; m.filtre = true; }
  dessiner(x, m);
  $('jeu').classList.toggle('a-toucher', !fini && phase !== 'chiffre');
  // Les chiffres du bas : répondre, ou n'en regarder qu'un dans les notes.
  const repond = phase === 'chiffre'; $('touches').hidden = fini || phase === 'case';
  $('touches').setAttribute('aria-label', repond ? 'Répondre' : 'Ne voir qu\'un chiffre dans les notes');
  $('touches').replaceChildren(...NEUF.map((d) => {
    const b = bouton(String(d), () => chiffre(d), true); if (!repond) b.setAttribute('aria-pressed', String(filtre === d)); return b;
  }), ...(repond ? [] : [Object.assign(bouton('Tous', () => chiffre(0), true), { className: 'discret tous' })]));
  if (fini) {
    const suivant = exo.n < nombre(t);
    $('suite').replaceChildren(suivant ? bouton('La leçon', () => montrerEtape(0), true) : bouton('Refaire', () => exercice(1), true),
      suivant ? bouton('Exercice suivant', () => exercice(exo.n + 1)) : bouton('Toutes les techniques', afficherMenu));
  } else {
    const reste = l.indices(x).length - indice;
    $('suite').replaceChildren(bouton('La leçon', () => montrerEtape(0), true), bouton(reste > 0 ? 'Un indice' : 'Voir la réponse', aider, true));
  }
}

function aider() {
  const l = LECONS[t].indices(exo.x); bloquer(400);
  if (exo.phase !== 'motif' && LECONS[t].type === 'motif') { exo.aide = true; finir(); return; } // deuxième question : pas d'indice prévu
  if (exo.indice >= l.length) { exo.aide = true; finir(); return; }
  $('texte').textContent = l[exo.indice++]; rafraichir();
}

function finir() {
  const { x, n, aide } = exo; const bravo = aide ? 'Voici la réponse.' : 'Bravo !';
  exo.phase = 'fini'; exo.touchees = []; bloquer(600);
  if (!aide && !(suivi.reussis[t] || []).includes(n)) { suivi.reussis[t] = [...(suivi.reussis[t] || []), n]; ecrire('sudoku-theorie', suivi); }
  // Avec la réponse, on redonne aussi ce qu'il fallait voir au départ.
  const e = LECONS[t].etapes(x);
  $('texte').textContent = `${bravo} ${aide && LECONS[t].type === 'motif' ? `${e[0].t} ` : ''}${e.at(-1).t}`;
  rafraichir();
}

function chiffre(d) {
  if (!exo || exo.phase === 'fini') return;
  if (exo.phase !== 'chiffre') { exo.filtre = d; rafraichir(); return; }
  if (d === exo.x.d[0]) { finir(); return; }
  const v = [...exo.x.v].map(Number); const vu = f.voisines[exo.x.cases[0]].find((j) => v[j] === d);
  $('texte').textContent = `Pas le ${d} : il y en a déjà un, ligne ${Math.floor(vu / 9) + 1}, colonne ${vu % 9 + 1}. Essaie encore.`;
}

let dernier = { i: -1, t: 0 };
function toucher(i) {
  if (!exo || exo.phase === 'fini' || exo.phase === 'chiffre') return;
  const { x, phase } = exo; const maintenant = performance.now();
  // Un double toucher involontaire ne doit pas annuler le choix qu'on vient de faire.
  if (dernier.i === i && maintenant - dernier.t < 350) return;
  dernier = { i, t: maintenant };
  if (x.v[i] !== '0') { $('texte').textContent = 'Cette case est déjà remplie. Touche une case avec des notes ou vide.'; return; }
  if (phase === 'case') {
    if (i === x.cases[0]) { finir(); return; }
    exo.touchees = [i]; rafraichir();
    if (!f.groupes[x.g[0]].includes(i)) $('texte').textContent = `Reste dans le bloc teinté : on y cherche la place du ${x.d[0]}.`;
    else $('texte').textContent = `Pas ici : cette case voit déjà un ${x.d[0]} dans sa ligne ou sa colonne.`;
    return;
  }
  if (phase === 'cible') {
    if (x.e.some(([j]) => j === i)) { finir(); return; }
    exo.touchees = [i]; rafraichir();
    $('texte').textContent = x.cases.includes(i) || x.autres?.includes(i) ? 'Cette case fait partie de la figure. Cherche en dehors.'
      : x.d.length === 1 ? `Cette case ne perd aucun ${x.d[0]}. Cherche une case touchée par la figure.` : 'Cette case ne perd rien. Regarde quelles cases sont touchées par la figure.';
    return;
  }
  // Trouver la figure : on touche ses cases, et retoucher une case l'enlève.
  const total = x.cases.length; const deja = exo.touchees.includes(i);
  if (!deja && exo.touchees.length === total) { $('texte').textContent = `Tu as déjà ${total} cases. Retouches-en une pour l'enlever.`; return; }
  exo.touchees = deja ? exo.touchees.filter((j) => j !== i) : [...exo.touchees, i];
  const n = exo.touchees.length; const bonnes = exo.touchees.filter((j) => x.cases.includes(j)).length;
  if (bonnes === total) {
    if (x.e.some(([j]) => !x.cases.includes(j))) {
      exo.phase = 'cible'; bloquer(500); exo.filtre = 0;
      const z = t === 'ywing' || t === 'xyzwing' ? x.d[2] : x.d.length === 1 ? x.d[0] : 0;
      $('texte').textContent = `Bien vu, c'est ça ! Maintenant, touche une case qui perd ${z ? `son ${z}` : 'un chiffre'} grâce à cette figure.`;
    } else { finir(); return; }
  } else if (n === total) $('texte').textContent = bonnes ? `Presque : ${bonnes} sur ${total} ${bonnes > 1 ? 'sont bonnes' : 'est bonne'}. Retouche une case pour l'enlever.` : 'Ce n\'est pas cette figure-là. Retouche une case pour l\'enlever, ou demande un indice.';
  else $('texte').textContent = `${LECONS[t].demande(x)} (${n} / ${total})`;
  rafraichir();
}

$('sortir').onclick = afficherMenu;
addEventListener('keydown', (e) => {
  if (!t || e.metaKey || e.ctrlKey || e.altKey || e.repeat || performance.now() < bloque) return;
  const n = /^[1-9]$/.test(e.key) ? Number(e.key) : Number(e.code.match(/^Digit([1-9])$/)?.[1]);
  if (e.key === 'Escape') afficherMenu();
  else if (exo) { if (n) chiffre(n); } else if (e.key === 'ArrowRight' && etape < LECONS[t].etapes(EXERCICES[t][0]).length) montrerEtape(etape + 1);
  else if (e.key === 'ArrowLeft' && etape) montrerEtape(etape - 1);
});
afficherMenu();
