// Fabrique jeux/mot-mystere/mots.js. Inutile pour jouer.
// node outils/fabriquer-mots.mjs <Lexique383.txt> <index.json du paquet npm an-array-of-french-words>
import { readFileSync, writeFileSync } from 'node:fs';

// Longueur → fréquence minimale (par million, moyenne films et livres) d'un mot à trouver.
const SEUILS = { 5: 3, 6: 5 };

// Relus à la main : grossiers, insultants, trop argotiques, presque étrangers, ou simples formes d'un autre mot.
const ECARTES = new Set(`
about amigo antan bahut baise boche bonne break cañon cents cette chier choir clodo condé corse crack crash ducon faîte ferré gaîté garce gitan gland gonze
group harde harem hosto indic jenny jésus jouir jules layon leurs louis lover mater maton matos merde mollo nègre negro notre nulle orgie ouais pénis pisse
pogne porno puant quels réglo rital river roder saoul saute sieur squaw sucer tapin telle téton thune toute vagin verge vieil votre zanzi piger baffe censé stock
abruti aubain baiser bander bâtard bordel bourre bougre cancer chiant choper débile dealer enculé foirer foutre führer gaffer gerber gicler gueule jucher
loulou marrer merder nichon parage pascal pisser pognon putain quelle quitte salaud salope saurer sexuel soviet sperme telles terrer thomas toubib toutes
trombe violer paumer piaule
`.trim().split(/\s+/).map(nu));

function nu(mot) { return mot.replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/\p{M}/gu, '').toUpperCase(); }

const [, , cheminLexique, cheminListe] = process.argv;
const [entete, ...lignes] = new TextDecoder('windows-1252').decode(readFileSync(cheminLexique)).split(/\r?\n/).filter(Boolean).map((l) => l.split('\t'));
const col = Object.fromEntries(entete.map((c, i) => [c.replace(/^\d+_/, ''), i]));
const nombre = (x) => Number((x || '0').replace(',', '.'));

const acceptes = { 5: new Set(), 6: new Set() }; const candidats = { 5: new Map(), 6: new Map() };
const accepter = (mot) => { const k = nu(mot); if (/^[A-Z]+$/.test(k)) acceptes[k.length]?.add(k); };
for (const l of lignes) {
  const mot = l[col.ortho]; accepter(mot);
  const k = nu(mot); const nature = l[col.cgram];
  if (!candidats[k.length] || !/^[A-Z]+$/.test(k)) continue;
  // Formes de base seulement : singulier, masculin, infinitif. Pas de pluriel ni de verbe conjugué.
  if (!(nature === 'ADV' || (mot === l[col.lemme] && (nature === 'VER' || nature.startsWith('ADJ') || (nature === 'NOM' && l[col.nombre] !== 'p'))))) continue;
  const f = (nombre(l[col.freqlemfilms2]) + nombre(l[col.freqlemlivres])) / 2;
  const formes = candidats[k.length].get(k) || {}; formes[mot] = Math.max(formes[mot] || 0, f); candidats[k.length].set(k, formes);
}
JSON.parse(readFileSync(cheminListe, 'utf8')).forEach(accepter);

const trouver = {};
for (const n of [5, 6]) {
  trouver[n] = [...candidats[n]].filter(([k]) => !ECARTES.has(k)).map(([k, formes]) => {
    const tri = Object.entries(formes).sort((a, b) => b[1] - a[1]);
    // Deux mots qui ne diffèrent que par l'accent (pêche, péché) : on montre les deux, sauf si l'un est très rare.
    return [k, tri[0][1], tri.filter(([, f]) => f >= tri[0][1] * 0.15).map(([m]) => m).join('/')];
  }).filter(([, f]) => f >= SEUILS[n]).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([, , m]) => m);
}
const objet = (o) => `{\n${Object.entries(o).map(([n, t]) => `  ${n}: '${t}',`).join('\n')}\n}`;
writeFileSync(new URL('../jeux/mot-mystere/mots.js', import.meta.url), `// Fabriqué par outils/fabriquer-mots.mjs, ne pas modifier à la main.
// D'après Lexique 3 (Boris New et Christophe Pallier, http://www.lexique.org), licence CC BY-SA 4.0.
// Cette liste, triée et réduite, est sous la même licence : https://creativecommons.org/licenses/by-sa/4.0/deed.fr
// Mots acceptés complétés avec an-array-of-french-words (MIT, © Zeke Sikelianos).

// Les mots à trouver. « / » sépare deux mots qui ne diffèrent que par les accents.
export const A_TROUVER = ${objet({ 5: trouver[5].join(' '), 6: trouver[6].join(' ') })};

// Tous les mots qu'on peut proposer, sans accents et collés bout à bout.
export const ACCEPTES = ${objet({ 5: [...acceptes[5]].sort().join(''), 6: [...acceptes[6]].sort().join('') })};
`);
for (const n of [5, 6]) console.log(n, 'lettres :', trouver[n].length, 'à trouver,', acceptes[n].size, 'acceptés');
