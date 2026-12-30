import { lire, ecrire } from '../../commun/sauvegarde.js';
import { duree } from '../../commun/temps.js';
import { GRILLES } from './grilles.js';

const $ = (id) => document.getElementById(id);
const ESSAIS = 4;

// resultats : numéro de grille → 'parfait' (sans erreur, du premier coup), 'trouvee' ou 'refaire'
// serie : grilles trouvées d'affilée à la première tentative ; temps : meilleur temps, même condition
const sauvegarde = { parties: {}, resultats: {}, serie: 0, meilleureSerie: 0, temps: null, chrono: false, ...lire('familles', {}) };
// partie : id, ordre (mots pas encore rangés), choisis, trouvees (rangs des familles), tentees, erreurs,
// horsCompte (continue après la 4e erreur), ms, sansChrono
let partie = null;
let finie = false; let enPause = false; let depuis = 0;

// Un toucher en trop, juste après un changement, ne doit rien choisir ni valider.
let bloque = 0;
const bloquer = (ms) => { bloque = performance.now() + ms; };
$('jeu').addEventListener('click', (e) => {
  if (performance.now() < bloque && !e.target.closest('#pause, #panneau')) { e.stopPropagation(); e.preventDefault(); bloque = Math.max(bloque, performance.now() + 350); }
}, true);

const grille = () => GRILLES.find((g) => g.id === partie.id);
const familleDe = (mot) => grille().familles.findIndex((f) => f.mots.includes(mot));
const pluriel = (n, un, des) => `${n} ${n > 1 ? des : un}`;
const melange = (l) => {
  const r = [...l];
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
};
const etat = (id) => sauvegarde.resultats[id];
const reussies = () => GRILLES.filter((g) => ['parfait', 'trouvee'].includes(etat(g.id)));
const nouvelles = () => GRILLES.filter((g) => !etat(g.id) && !sauvegarde.parties[g.id]);
const aRefaire = () => GRILLES.filter((g) => etat(g.id) === 'refaire');
const enCours = () => Object.values(sauvegarde.parties).sort((a, b) => b.date - a.date)[0];

/* ---------- Sauvegarde ---------- */

const ecoule = () => partie.ms + (depuis ? performance.now() - depuis : 0);

function enregistrer() {
  if (partie && !finie) sauvegarde.parties[partie.id] = { ...partie, ms: Math.round(ecoule()), date: Date.now() };
  if (!ecrire('familles', sauvegarde)) $('info').textContent = 'Sauvegarde impossible sur cet appareil';
  const n = reussies().length; const p = enCours();
  const parfaites = GRILLES.filter((g) => etat(g.id) === 'parfait').length;
  ecrire('resume:familles', {
    record: n ? `${pluriel(n, 'grille', 'grilles')} sur ${GRILLES.length}${parfaites ? `, ${parfaites} sans erreur` : ''}` : '',
    enCours: p ? `grille ${p.id}, ${pluriel(p.trouvees.length, 'famille', 'familles')} sur 4` : '',
  });
}

/* ---------- Menu ---------- */

const bouton = (texte, action, classe = '') => {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = texte; b.className = classe; b.onclick = action; return b;
};
const MARQUES = { parfait: ['★', 'sans erreur'], trouvee: ['✓', 'trouvée'], refaire: ['↻', 'à refaire'] };

function afficherMenu() {
  if (partie) { arreter(); enregistrer(); }
  partie = null;
  $('chrono-oui').checked = sauvegarde.chrono;
  const p = enCours(); const suite = nouvelles()[0]; const refaire = aRefaire().filter((g) => !sauvegarde.parties[g.id]);
  $('actions').replaceChildren(...[
    p && bouton(`Reprendre la grille ${p.id}`, () => jouer(p.id)),
    suite && bouton(p ? 'Nouvelle grille' : 'Jouer', () => jouer(suite.id), p ? 'discret' : ''),
    refaire.length && bouton(`Refaire mes grilles ratées (${refaire.length})`, () => jouer(melange(refaire)[0].id), 'discret'),
  ].filter(Boolean));
  const lignes = [];
  if (reussies().length) lignes.push(`${pluriel(reussies().length, 'grille trouvée', 'grilles trouvées')} sur ${GRILLES.length}.`);
  if (sauvegarde.meilleureSerie > 1) lignes.push(`Meilleure série : ${sauvegarde.meilleureSerie} d'affilée.`);
  if (sauvegarde.temps != null) lignes.push(`Meilleur temps : ${duree(sauvegarde.temps)}.`);
  $('bilan').textContent = lignes.join(' ');
  $('legende').textContent = Object.values(MARQUES).map(([m, t]) => `${m} ${t}`).join(' · ');
  $('liste').replaceChildren(...GRILLES.map(({ id }) => {
    const [marque, texte] = MARQUES[etat(id)] || ['', '']; const cours = sauvegarde.parties[id];
    const b = bouton(String(id), () => jouer(id), cours ? 'en-cours' : '');
    const petit = document.createElement('small'); petit.textContent = marque; b.append(petit);
    b.setAttribute('aria-label', ['Grille ' + id, texte, cours && 'en cours'].filter(Boolean).join(', ')); return b;
  }));
  montrer('menu');
}

function montrer(ecran) {
  for (const id of ['menu', 'jeu']) $(id).hidden = id !== ecran;
  document.body.classList.toggle('en-jeu', ecran === 'jeu');
}

function jouer(id) {
  arreter();
  const reprise = sauvegarde.parties[id];
  partie = reprise ? structuredClone(reprise) : { id, ordre: [], choisis: [], trouvees: [], tentees: [], erreurs: 0, horsCompte: false, ms: 0, sansChrono: !sauvegarde.chrono };
  if (!reprise) partie.ordre = melange(grille().familles.flatMap((f) => f.mots));
  if (!sauvegarde.chrono) partie.sansChrono = true;
  finie = false; enPause = false;
  $('panneau').hidden = true; $('pause').hidden = false; $('fin').hidden = true; $('cote').scrollTop = 0;
  $('chrono').hidden = partie.sansChrono;
  montrer('jeu'); scrollTo(0, 0); bloquer(400);
  depuis = performance.now(); afficherChrono();
  dire(reprise ? '' : 'Touche quatre mots qui vont ensemble, puis « Valider ».');
  dessiner(); enregistrer();
}

/* ---------- La grille ---------- */

const dire = (texte) => { $('info').textContent = texte; };
const actif = () => partie && !enPause && !finie;
const arretee = () => partie.erreurs >= ESSAIS && !partie.horsCompte; // attend « Continuer » ou « Voir la solution »

function bande(k, revelee) {
  const { nom, mots } = grille().familles[k]; const d = document.createElement('div');
  d.className = `famille ${revelee ? 'revelee' : ''}`; d.style.setProperty('--f', `var(--f${k})`);
  const s = document.createElement('strong'); s.textContent = nom;
  const l = document.createElement('span'); l.textContent = mots.join(', ');
  d.append(s, l); return d;
}

function dessiner() {
  const { ordre, choisis, trouvees, erreurs, horsCompte } = partie;
  const restantes = finie ? [0, 1, 2, 3].filter((k) => !trouvees.includes(k)) : [];
  $('trouvees').style.setProperty('--n', trouvees.length + restantes.length);
  $('trouvees').replaceChildren(...trouvees.map((k) => bande(k, false)), ...restantes.map((k) => bande(k, true)));
  const mots = finie ? [] : ordre;
  $('mots').style.setProperty('--n', mots.length / 4);
  $('mots').replaceChildren(...mots.map((m) => {
    const b = bouton(m, () => choisir(m)); b.style.setProperty('--l', Math.max(5, ...m.split(/[ -]/).map((x) => x.length)));
    b.setAttribute('aria-pressed', String(choisis.includes(m))); return b;
  }));
  $('compteur').textContent = finie ? `Grille ${partie.id}` : `Grille ${partie.id} · ${trouvees.length} / 4`;
  $('saisie').hidden = finie || arretee(); $('epuise').hidden = finie || !arretee();
  const reste = ESSAIS - erreurs;
  $('essais').textContent = horsCompte ? 'Tu finis pour le plaisir, sans limite.' : reste === 1 ? 'Encore une erreur possible' : `Encore ${reste} erreurs possibles`;
  $('valider').disabled = choisis.length !== 4; $('vider').disabled = !choisis.length;
}

function choisir(mot) {
  if (!actif() || arretee()) return;
  const deja = partie.choisis.includes(mot);
  if (!deja && partie.choisis.length === 4) { dire('Quatre mots au maximum. Touche un mot choisi pour l\'enlever.'); return; }
  partie.choisis = deja ? partie.choisis.filter((m) => m !== mot) : [...partie.choisis, mot];
  dire('');
  // On change le bouton sur place, pour garder le focus et éviter tout clignotement.
  [...$('mots').children].forEach((b) => b.setAttribute('aria-pressed', String(partie.choisis.includes(b.textContent))));
  $('valider').disabled = partie.choisis.length !== 4; $('vider').disabled = !partie.choisis.length;
  enregistrer();
}

function valider() {
  if (!actif() || arretee() || partie.choisis.length !== 4) return;
  const cle = [...partie.choisis].sort().join('|');
  // Reproposer la même chose, ou toucher deux fois « Valider », ne coûte rien.
  if (partie.tentees.includes(cle)) { dire('Tu as déjà essayé ces quatre mots.'); return; }
  const compte = [0, 0, 0, 0]; partie.choisis.forEach((m) => { compte[familleDe(m)]++; });
  const mieux = Math.max(...compte);
  bloquer(450);
  if (mieux === 4) {
    const k = compte.indexOf(4);
    partie.trouvees.push(k); partie.ordre = partie.ordre.filter((m) => familleDe(m) !== k); partie.choisis = [];
    // Quand il ne reste que quatre mots, la dernière famille est forcément la bonne.
    if (partie.trouvees.length === 3) { partie.trouvees.push([0, 1, 2, 3].find((x) => !partie.trouvees.includes(x))); terminer(); return; }
    dire(`Oui ! ${grille().familles[k].nom}.`);
  } else {
    partie.tentees.push(cle); partie.erreurs++;
    dire(mieux === 3 ? 'Presque : trois de ces mots vont ensemble.' : 'Non, pas ces quatre-là.');
  }
  dessiner(); enregistrer();
}

$('valider').onclick = valider;
$('vider').onclick = () => { if (actif()) { partie.choisis = []; dire(''); dessiner(); enregistrer(); } };
$('melanger').onclick = () => { if (actif()) { partie.ordre = melange(partie.ordre); dessiner(); enregistrer(); } };
$('continuer').onclick = () => { partie.horsCompte = true; partie.choisis = []; dire(''); bloquer(400); dessiner(); enregistrer(); };
$('solution').onclick = () => terminer();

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
  $('panneau-texte').textContent = `Grille ${partie.id}, ${pluriel(partie.trouvees.length, 'famille trouvée', 'familles trouvées')} sur 4. Ta partie est gardée, même si tu fermes l'appli.`;
  $('panneau').hidden = false; $('reprendre').focus({ preventScroll: true });
}
$('pause').onclick = mettreEnPause;
$('reprendre').onclick = () => { enPause = false; $('panneau').hidden = true; depuis = performance.now(); bloquer(300); };
$('quitter').onclick = afficherMenu;
$('abandonner').onclick = () => {
  if (partie.trouvees.length || partie.erreurs) { terminer(); return; }
  // Rien n'a été essayé : la grille reste neuve.
  arreter(); delete sauvegarde.parties[partie.id]; partie = null; enregistrer(); afficherMenu();
};

function terminer() {
  arreter(); finie = true; enPause = false; bloquer(700);
  const { id, trouvees, erreurs, horsCompte, sansChrono } = partie; const avant = etat(id);
  const complete = trouvees.length === 4; const gagnee = complete && !horsCompte;
  delete sauvegarde.parties[id];
  let titre; const phrases = [];
  if (gagnee) {
    titre = erreurs ? 'Grille trouvée !' : 'Sans une erreur !';
    if (erreurs) phrases.push(`${pluriel(erreurs, 'erreur', 'erreurs')} en route.`);
    if (!avant) {
      sauvegarde.serie++;
      if (sauvegarde.serie > 1) phrases.push(`${sauvegarde.serie} grilles d'affilée${sauvegarde.serie > sauvegarde.meilleureSerie ? ', ta meilleure série' : ''}.`);
      sauvegarde.meilleureSerie = Math.max(sauvegarde.meilleureSerie, sauvegarde.serie);
      if (!sansChrono) {
        const ms = Math.round(partie.ms); const ancien = sauvegarde.temps;
        phrases.push(`Temps : ${duree(ms)}${ancien == null ? '' : ms < ancien ? `, nouveau record (avant : ${duree(ancien)})` : `, record : ${duree(ancien)}`}.`);
        sauvegarde.temps = ancien == null ? ms : Math.min(ancien, ms);
      }
    }
    // Une grille déjà ratée ou déjà vue peut devenir « trouvée », mais pas « sans erreur ».
    sauvegarde.resultats[id] = avant === 'parfait' || (!avant && !erreurs) ? 'parfait' : 'trouvee';
  } else {
    titre = complete ? 'Toutes les familles y sont' : 'La solution';
    phrases.push(complete ? 'Tu l\'as finie malgré tout.' : trouvees.length ? 'En pointillés, ce qu\'il te restait à trouver.' : '');
    if (!avant) sauvegarde.serie = 0;
    if (!avant || avant === 'refaire') { sauvegarde.resultats[id] = 'refaire'; phrases.push('Elle reviendra dans « Refaire mes grilles ratées ».'); }
  }
  const { familles, pieges } = grille();
  $('pieges').textContent = 'Les pièges : ' + Object.entries(pieges).map(([m, l]) => `${m} faisait penser à « ${l.map((k) => familles[k].nom).join(' » et « ')} »`).join(' ; ') + '.';
  $('score').textContent = titre; $('commentaire').textContent = phrases.filter(Boolean).join(' ');
  const suite = nouvelles()[0]; const refaire = aRefaire().filter((g) => g.id !== id && !sauvegarde.parties[g.id]);
  $('fin-boutons').replaceChildren(...[
    suite ? bouton('Grille suivante', () => jouer(suite.id)) : refaire.length && bouton('Refaire une grille ratée', () => jouer(melange(refaire)[0].id)),
    bouton('Toutes les grilles', afficherMenu, 'discret'),
  ].filter(Boolean));
  $('panneau').hidden = true; $('pause').hidden = true; $('chrono').hidden = true; $('fin').hidden = false; $('cote').scrollTop = 0;
  dessiner(); enregistrer();
}

$('chrono-oui').onchange = (e) => { sauvegarde.chrono = e.target.checked; enregistrer(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) mettreEnPause(); });
addEventListener('pagehide', mettreEnPause);

afficherMenu();
if (location.hash === '#hasard') {
  history.replaceState(null, '', location.pathname);
  const id = enCours()?.id ?? (nouvelles()[0] || melange(aRefaire())[0] || melange(GRILLES)[0]).id;
  jouer(id);
}
