import { lire, ecrire } from '../../commun/sauvegarde.js';
import { duree } from '../../commun/temps.js';
import { A_TROUVER, ACCEPTES } from './mots.js';

const $ = (id) => document.getElementById(id);
const ESSAIS = 6;
const LONGUEURS = [5, 6];
const RETOUR = 4; // un mot raté peut revenir après ce nombre de parties

const nu = (mot) => mot.replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
// Mot sans accents → façons de l'écrire
const MOTS = Object.fromEntries(LONGUEURS.map((n) => [n, new Map(A_TROUVER[n].split(' ').map((m) => [nu(m.split('/')[0]), m.split('/')]))]));
const connus = {};
function existe(mot) {
  const n = mot.length;
  connus[n] ??= new Set(ACCEPTES[n].match(new RegExp(`.{${n}}`, 'g')));
  return connus[n].has(mot);
}

// Par longueur : trouves (mot → nombre d'essais), rates (mot → numéro de la partie), parties (terminées),
// serie et repartition ne comptent que les mots jamais vus ; temps : meilleur temps, même condition
const vide = () => ({ trouves: {}, rates: {}, parties: 0, serie: 0, meilleureSerie: 0, repartition: [0, 0, 0, 0, 0, 0], temps: null, partie: null });
const sauvegarde = { chrono: false, ...lire('mot-mystere', {}) };
for (const n of LONGUEURS) sauvegarde[n] = { ...vide(), ...sauvegarde[n] };
// partie : mot, essais (mots validés), saisie, revu (mot déjà vu dans une ancienne partie), ms, sansChrono
let partie = null; let n = 5;
let finie = false; let enPause = false; let depuis = 0;

// Un toucher en trop, juste après un changement, ne doit rien valider. Les lettres, elles, ne sont jamais perdues.
let bloque = 0;
const bloquer = (ms) => { bloque = performance.now() + ms; };
const tropTot = () => performance.now() < bloque;
$('jeu').addEventListener('click', (e) => {
  if (tropTot() && e.target.closest('#valider, #fin')) { e.stopPropagation(); e.preventDefault(); bloque = Math.max(bloque, performance.now() + 350); }
}, true);

const pluriel = (x, un, des) => `${x} ${x > 1 ? des : un}`;
const hasard = (l) => l[Math.floor(Math.random() * l.length)];
const bouton = (texte, action, classe = '') => {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = texte; b.className = classe; b.onclick = action; return b;
};
const element = (balise, texte, classe = '') => { const e = document.createElement(balise); e.textContent = texte; e.className = classe; return e; };

/* ---------- Sauvegarde ---------- */

const ecoule = () => partie.ms + (depuis ? performance.now() - depuis : 0);

function enregistrer() {
  if (partie) sauvegarde[n].partie = finie ? null : { ...partie, ms: Math.round(ecoule()), date: Date.now() };
  if (!ecrire('mot-mystere', sauvegarde)) dire('Sauvegarde impossible sur cet appareil');
  const trouves = LONGUEURS.reduce((t, l) => t + Object.keys(sauvegarde[l].trouves).length, 0);
  const serie = Math.max(...LONGUEURS.map((l) => sauvegarde[l].meilleureSerie));
  const cours = LONGUEURS.filter((l) => sauvegarde[l].partie).map((l) => `${l} lettres, essai ${sauvegarde[l].partie.essais.length + 1} sur ${ESSAIS}`);
  ecrire('resume:mot-mystere', {
    record: trouves ? `${pluriel(trouves, 'mot trouvé', 'mots trouvés')}${serie > 1 ? `, série de ${serie}` : ''}` : '',
    enCours: cours.join(' ; '),
  });
}

/* ---------- Menu ---------- */

function afficherMenu() {
  if (partie) { arreter(); enregistrer(); }
  partie = null;
  $('chrono-oui').checked = sauvegarde.chrono;
  $('actions').replaceChildren(...LONGUEURS.flatMap((l) => {
    const s = sauvegarde[l]; const rates = Object.keys(s.rates).length;
    return [
      bouton(s.partie ? `Reprendre le mot de ${l} lettres` : `Un mot de ${l} lettres`, () => jouer(l)),
      rates && !s.partie && bouton(`Revoir un mot raté de ${l} lettres (${rates})`, () => jouer(l, true), 'discret'),
    ].filter(Boolean);
  }));
  $('bilan').replaceChildren(...LONGUEURS.filter((l) => sauvegarde[l].parties).flatMap((l) => {
    const s = sauvegarde[l]; const max = Math.max(1, ...s.repartition);
    const lignes = [`${pluriel(Object.keys(s.trouves).length, 'mot trouvé', 'mots trouvés')} sur ${MOTS[l].size}.`];
    if (s.meilleureSerie > 1) lignes.push(`Meilleure série : ${s.meilleureSerie} d'affilée.`);
    if (s.temps != null) lignes.push(`Meilleur temps : ${duree(s.temps)}.`);
    const barres = element('div', '', 'barres');
    s.repartition.forEach((x, i) => {
      const b = element('span', String(x), 'barre'); b.style.setProperty('--p', x / max);
      barres.append(element('span', i ? `${i + 1} essais` : '1 essai'), b);
    });
    return [element('h2', `Mes mots de ${l} lettres`), element('p', lignes.join(' ')), barres];
  }));
  montrer('menu');
}

function montrer(ecran) {
  for (const id of ['menu', 'jeu']) $(id).hidden = id !== ecran;
  document.body.classList.toggle('en-jeu', ecran === 'jeu');
}

function tirer(revoir) {
  const { trouves, rates, parties } = sauvegarde[n]; const connu = (m) => MOTS[n].has(m);
  const anciens = Object.keys(rates).filter(connu);
  if (revoir && anciens.length) return hasard(anciens);
  const murs = anciens.filter((m) => parties - rates[m] >= RETOUR);
  if (murs.length && Math.random() < 0.35) return hasard(murs);
  const neufs = [...MOTS[n].keys()].filter((m) => !(m in trouves) && !(m in rates));
  return hasard(neufs.length ? neufs : anciens.length ? anciens : [...MOTS[n].keys()]);
}

function jouer(longueur, revoir = false) {
  arreter(); n = longueur; const s = sauvegarde[n];
  // Si la liste change un jour, une partie sur un mot retiré est simplement remplacée.
  const reprise = s.partie && MOTS[n].has(s.partie.mot) ? structuredClone(s.partie) : null;
  if (reprise) partie = reprise;
  else {
    const mot = tirer(revoir);
    partie = { mot, essais: [], saisie: '', revu: mot in s.trouves || mot in s.rates, ms: 0, sansChrono: !sauvegarde.chrono };
  }
  if (!sauvegarde.chrono) partie.sansChrono = true;
  finie = false; enPause = false;
  $('panneau').hidden = true; $('pause').hidden = false; $('fin').hidden = true; $('clavier').hidden = false; $('info').hidden = false;
  $('chrono').hidden = partie.sansChrono;
  montrer('jeu'); scrollTo(0, 0); bloquer(400);
  depuis = performance.now(); afficherChrono();
  dire(reprise ? '' : partie.revu ? 'Un mot que tu as déjà croisé.' : `Tape un mot de ${n} lettres, puis « Valider ».`);
  dessiner(); enregistrer();
}

/* ---------- La grille ---------- */

const dire = (texte) => { $('info').textContent = texte; };
const actif = () => partie && !enPause && !finie;

// Une lettre n'est signalée qu'autant de fois qu'elle est dans le mot, les bien placées d'abord.
function corriger(essai, mot) {
  const etats = Array(mot.length).fill('non'); const reste = {};
  [...mot].forEach((c, i) => { if (essai[i] === c) etats[i] = 'bien'; else reste[c] = (reste[c] || 0) + 1; });
  [...essai].forEach((c, i) => { if (etats[i] !== 'bien' && reste[c]) { etats[i] = 'mal'; reste[c]--; } });
  return etats;
}
const DITS = { bien: 'bien placé', mal: 'mal placé', non: 'absent' };

const touches = {};
for (const rang of ['AZERTYUIOP', 'QSDFGHJKLM', '+WXCVBN-']) {
  const r = element('div', '', 'rang');
  for (const c of rang) {
    if (c === '+') { const b = bouton('Valider', valider); b.id = 'valider'; r.append(b); }
    else if (c === '-') { const b = bouton('⌫', effacer, 'discret'); b.id = 'effacer'; b.setAttribute('aria-label', 'Effacer la dernière lettre'); r.append(b); }
    else { touches[c] = bouton(c, () => ajouter(c)); r.append(touches[c]); }
  }
  $('clavier').append(r);
}

function dessiner() {
  const { mot, essais } = partie; const force = { non: 1, mal: 2, bien: 3 }; const lettres = {};
  $('grille').style.setProperty('--n', n);
  $('grille').replaceChildren(...Array.from({ length: ESSAIS }, (_, i) => {
    const r = element('div', '', 'ligne'); const essai = essais[i];
    const etats = essai ? corriger(essai, mot) : [];
    if (essai) {
      r.setAttribute('role', 'img'); r.setAttribute('aria-label', [...essai].map((c, k) => `${c} ${DITS[etats[k]]}`).join(', '));
      [...essai].forEach((c, k) => { if (!lettres[c] || force[etats[k]] > force[lettres[c]]) lettres[c] = etats[k]; });
    }
    r.append(...Array.from({ length: n }, (_, k) => element('span', essai ? essai[k] : '', `case ${etats[k] || ''}`)));
    return r;
  }));
  for (const [c, b] of Object.entries(touches)) {
    b.className = lettres[c] || '';
    b.setAttribute('aria-label', lettres[c] ? `${c}, ${DITS[lettres[c]]}` : c);
  }
  $('compteur').textContent = finie ? `${n} lettres` : `Essai ${essais.length + 1} sur ${ESSAIS}`;
  dessinerSaisie();
}

function dessinerSaisie() {
  if (finie) return;
  const ligne = $('grille').children[partie.essais.length];
  [...ligne.children].forEach((c, k) => {
    c.textContent = partie.saisie[k] || ''; c.className = `case ${k < partie.saisie.length ? 'pleine' : k === partie.saisie.length ? 'ici' : ''}`;
  });
}

function ajouter(c) {
  if (!actif() || partie.saisie.length >= n) return;
  partie.saisie += c; dire(''); dessinerSaisie(); enregistrer();
}
function effacer() {
  if (!actif() || !partie.saisie) return;
  partie.saisie = partie.saisie.slice(0, -1); dire(''); dessinerSaisie(); enregistrer();
}

function valider() {
  if (!actif() || tropTot()) return;
  const essai = partie.saisie; const manque = n - essai.length;
  if (manque) { dire(essai ? `Il manque ${pluriel(manque, 'lettre', 'lettres')}.` : `Tape un mot de ${n} lettres.`); return; }
  if (partie.essais.includes(essai)) { dire('Tu as déjà essayé ce mot.'); return; }
  if (!existe(essai) && !MOTS[n].has(essai)) { dire('Je ne connais pas ce mot. Il ne te coûte rien.'); return; }
  partie.essais.push(essai); partie.saisie = ''; bloquer(450);
  if (essai === partie.mot || partie.essais.length === ESSAIS) { terminer(); return; }
  dire(''); dessiner(); enregistrer();
}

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
  $('panneau-texte').textContent = `${pluriel(partie.essais.length, 'essai utilisé', 'essais utilisés')} sur ${ESSAIS}. Ta partie est gardée, même si tu fermes l'appli.`;
  $('panneau').hidden = false; $('reprendre').focus({ preventScroll: true });
}
$('pause').onclick = mettreEnPause;
$('reprendre').onclick = () => { enPause = false; $('panneau').hidden = true; $('reprendre').blur(); depuis = performance.now(); bloquer(300); };
$('quitter').onclick = afficherMenu;
$('abandonner').onclick = () => {
  if (partie.essais.length) { terminer(); return; }
  // Rien n'a été essayé : le mot reste secret et pourra revenir.
  arreter(); sauvegarde[n].partie = null; partie = null; enregistrer(); afficherMenu();
};

function terminer() {
  arreter(); finie = true; enPause = false; bloquer(700);
  const s = sauvegarde[n]; const { mot, essais, revu, sansChrono } = partie; const coups = essais.length;
  const gagne = essais.at(-1) === mot; const phrases = []; let titre;
  s.parties++;
  if (gagne) {
    titre = coups === 1 ? 'Du premier coup !' : `Trouvé en ${coups} essais !`;
    s.trouves[mot] = Math.min(coups, s.trouves[mot] ?? ESSAIS); delete s.rates[mot];
    if (revu) phrases.push('Un mot déjà croisé, il ne change pas ta série.');
    else {
      s.repartition[coups - 1]++; s.serie++;
      if (s.serie > 1) phrases.push(`${s.serie} mots d'affilée${s.serie > s.meilleureSerie ? ', ta meilleure série' : ''}.`);
      s.meilleureSerie = Math.max(s.meilleureSerie, s.serie);
      if (!sansChrono) {
        const ms = Math.round(partie.ms); const ancien = s.temps;
        phrases.push(`Temps : ${duree(ms)}${ancien == null ? '' : ms < ancien ? `, nouveau record (avant : ${duree(ancien)})` : `, record : ${duree(ancien)}`}.`);
        s.temps = ancien == null ? ms : Math.min(ancien, ms);
      }
    }
  } else {
    titre = 'Pas cette fois';
    s.rates[mot] = s.parties; if (!revu) s.serie = 0;
    phrases.push('Il reviendra dans quelques parties.');
  }
  const formes = MOTS[n].get(mot);
  $('score').textContent = titre;
  $('reponse').replaceChildren('Le mot était ', ...formes.flatMap((m, i) => [i ? ' ou ' : '', element('strong', m)]), '.');
  $('definition').href = `https://fr.wiktionary.org/wiki/${encodeURIComponent(formes[0])}`;
  $('commentaire').textContent = phrases.join(' ');
  const suite = bouton('Mot suivant', () => jouer(n));
  $('fin-boutons').replaceChildren(suite, bouton('Menu du jeu', afficherMenu, 'discret'));
  $('panneau').hidden = true; $('pause').hidden = true; $('chrono').hidden = true; $('clavier').hidden = true; $('info').hidden = true;
  $('fin').hidden = false; $('cote').scrollTop = 0;
  dessiner(); enregistrer(); suite.focus({ preventScroll: true });
}

// Clavier du Mac.
document.addEventListener('keydown', (e) => {
  if (!partie || enPause || e.ctrlKey || e.metaKey || e.altKey) return;
  if (finie) { if (e.key === 'Enter' && (tropTot() || e.repeat)) e.preventDefault(); return; }
  if (e.key === 'Enter') {
    if (e.target.id === 'pause') return;
    e.preventDefault(); if (!e.repeat) valider();
  } else if (e.key === 'Backspace') { e.preventDefault(); effacer(); }
  else if (e.key.length === 1 && !e.repeat) { const c = nu(e.key); if (/^[A-Z]$/.test(c)) { e.preventDefault(); ajouter(c); } }
});

$('chrono-oui').onchange = (e) => { sauvegarde.chrono = e.target.checked; enregistrer(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) mettreEnPause(); });
addEventListener('pagehide', mettreEnPause);

afficherMenu();
if (location.hash === '#hasard') {
  history.replaceState(null, '', location.pathname);
  jouer(LONGUEURS.find((l) => sauvegarde[l].partie) ?? hasard(LONGUEURS));
}
