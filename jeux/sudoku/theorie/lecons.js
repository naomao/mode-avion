// Les textes des leçons. Chaque étape a un texte (t) et ce qu'il faut montrer (m) :
// jaune et bleu (cases), zone (cases légèrement teintées), vise (chiffres en gras dans les notes), barre (montrer les chiffres effacés).
import { FORMES } from '../moteur.js';

const f = FORMES.classique;
const BLOCS = ['en haut à gauche', 'en haut au milieu', 'en haut à droite', 'au milieu à gauche', 'du centre', 'au milieu à droite', 'en bas à gauche', 'en bas au milieu', 'en bas à droite'];
const groupe = (k) => (k < 9 ? `la ligne ${k + 1}` : k < 18 ? `la colonne ${k - 8}` : `le bloc ${BLOCS[k - 18]}`);
export const nomCase = (i) => `ligne ${Math.floor(i / 9) + 1}, colonne ${i % 9 + 1}`;
const et = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} et ${l.at(-1)}` : String(l[0]));
const ou = (l) => { const m = [...l].sort(); return `${m.slice(0, -1).join(', ')} ou ${m.at(-1)}`; };
const cases = (...ks) => ks.flatMap((k) => f.groupes[k]);
const rouge = (x) => (x.e.reduce((n, [, l]) => n + l.length, 0) > 1 ? 'Les chiffres barrés en rouge s\'effacent.' : 'Le chiffre barré en rouge s\'efface.');
const enLignes = (x) => x.g[0] < 9;

// Les mêmes chiffres, ailleurs, qui interdisent des cases du bloc.
function bloqueurs(x) {
  const v = [...x.v].map(Number);
  return v.map((n, i) => (n === x.d[0] && f.groupes[x.g[0]].some((j) => !v[j] && j !== x.cases[0] && f.estVoisine[i].has(j)) ? i : -1)).filter((i) => i >= 0);
}

const poisson = (n) => ({
  etapes: (x) => {
    const [base, travers] = enLignes(x) ? ['lignes', 'colonnes'] : ['colonnes', 'lignes']; const d = x.d[0];
    const fin = n === 2 ? 'Deux' : 'Trois'; const nombre = fin.toLowerCase();
    const b = x.g.slice(0, n); const t = x.g.slice(n); const num = (l) => et(l.map((k) => (k % 9) + 1).sort());
    return [
      { t: `Regarde les ${d}. Dans les ${base} ${num(b)}, ils n'ont de place que dans les cases jaunes. Et toutes ces cases tombent dans ${nombre} ${travers} seulement : ${num(t)}.`, m: { jaune: x.cases, zone: cases(...b), vise: x.d } },
      { t: `Chacune de ces ${nombre} ${base} a besoin d'un ${d}, et deux ${d} ne peuvent pas partager une même ${travers.slice(0, -1)}. Les ${nombre} ${d} occupent donc forcément les ${travers} ${num(t)}.`, m: { jaune: x.cases, zone: cases(...t), vise: x.d } },
      { t: `Il n'y a plus de place pour un autre ${d} dans ces ${travers}, en dehors des cases jaunes. ${rouge(x)}`, m: { jaune: x.cases, zone: cases(...t), vise: x.d, barre: true } },
    ];
  },
  indices: (x) => [`Regarde seulement les ${x.d[0]}.`, `Cherche dans les ${enLignes(x) ? 'lignes' : 'colonnes'} ${et(x.g.slice(0, n).map((k) => (k % 9) + 1).sort())}.`],
});

export const LECONS = {
  place: {
    nom: 'La seule place', partie: 0, type: 'case',
    idee: 'Dans un bloc, un chiffre doit bien aller quelque part. Si une seule case peut le recevoir, c\'est là. C\'est le premier réflexe, et il suffit pour les grilles Facile.',
    etapes: (x) => [
      { t: `On cherche où va le ${x.d[0]} dans ${groupe(x.g[0])}. Il a plusieurs cases vides.`, m: { zone: cases(x.g[0]) } },
      { t: `Les ${x.d[0]} en bleu interdisent toute leur ligne et toute leur colonne. Suis-les jusqu'au bloc : ils éliminent des cases.`, m: { zone: cases(x.g[0]), bleu: bloqueurs(x) } },
      { t: `Il ne reste que la case jaune. Le ${x.d[0]} va là, sans aucun doute.`, m: { zone: cases(x.g[0]), bleu: bloqueurs(x), jaune: x.cases, ecrit: true } },
    ],
    demande: (x) => `Où va le ${x.d[0]} dans ${groupe(x.g[0])} ? Touche la case.`,
    indices: (x) => [`Regarde les ${x.d[0]} en bleu, puis suis leurs lignes et leurs colonnes.`],
  },
  choix: {
    nom: 'Le seul choix', partie: 0, type: 'chiffre',
    idee: 'Cette fois, on part d\'une case. On regarde tout ce qui est déjà pris dans sa ligne, sa colonne et son bloc. S\'il ne reste qu\'un chiffre, c\'est lui.',
    etapes: (x) => {
      const i = x.cases[0]; const v = [...x.v].map(Number); const l = Math.floor(i / 9); const c = 9 + (i % 9); const b = f.groupes.findIndex((g, k) => k > 17 && g.includes(i));
      const pris = (k) => f.groupes[k].map((j) => v[j]).filter(Boolean).sort();
      const dit = (k) => (pris(k).length ? et(pris(k)) : 'aucun chiffre');
      return [
        { t: `Prenons la case jaune. Les cases teintées sont sa ligne, sa colonne et son bloc : aucun de leurs chiffres ne peut y aller.`, m: { jaune: x.cases, zone: f.voisines[i] } },
        { t: `Dans sa ligne : ${dit(l)}. Dans sa colonne : ${dit(c)}. Dans son bloc : ${dit(b)}.`, m: { jaune: x.cases, zone: f.voisines[i] } },
        { t: `De 1 à 9, il ne manque que le ${x.d[0]}. C'est le seul choix.`, m: { jaune: x.cases, zone: f.voisines[i], ecrit: true } },
      ];
    },
    demande: () => 'Quel chiffre va dans la case jaune ?',
    indices: () => ['Compte de 1 à 9 et barre ce que tu vois dans les cases teintées.'],
  },
  coince: {
    nom: 'Le chiffre coincé', partie: 1, type: 'motif',
    idee: 'À partir d\'ici, on se sert des notes : tous les chiffres encore possibles dans chaque case. Parfois, on ne sait pas dans quelle case va un chiffre, mais on sait déjà dans quelle ligne. C\'est assez pour en effacer ailleurs.',
    etapes: (x) => {
      const [a, b] = x.g; const d = x.d[0];
      return [
        { t: `Regarde ${groupe(a)}. Les seules places possibles pour le ${d} sont les cases jaunes.`, m: { zone: cases(a), jaune: x.cases, vise: x.d } },
        { t: `Ces cases sont aussi toutes dans ${groupe(b)}. Quelle que soit la bonne, le ${d} de ${groupe(b).replace(/^le /, 'ce ').replace(/^la /, 'cette ').replace(/ \d+$/, '').replace(/^ce bloc.*/, 'ce bloc')} est déjà pris par une case jaune.`, m: { zone: cases(b), jaune: x.cases, vise: x.d } },
        { t: `Aucun autre ${d} n'est donc possible dans ${groupe(b)}. ${rouge(x)}`, m: { zone: cases(b), jaune: x.cases, vise: x.d, barre: true } },
      ];
    },
    demande: (x) => `Un chiffre est coincé dans ${x.cases.length} cases, et ça permet d'en effacer un ailleurs. Touche ces ${x.cases.length} cases.`,
    indices: (x) => [`Regarde seulement les ${x.d[0]}.`, `Où peut aller le ${x.d[0]} dans ${groupe(x.g[0])} ?`],
  },
  paire: {
    nom: 'La paire', partie: 1, type: 'motif',
    idee: 'Deux cases du même groupe (ligne, colonne ou bloc) qui n\'ont que les deux mêmes chiffres possibles : à elles deux, elles les prennent forcément.',
    etapes: (x) => [
      { t: `Dans ${groupe(x.g[0])}, les deux cases jaunes ne peuvent contenir que ${ou(x.d)}.`, m: { jaune: x.cases, zone: cases(x.g[0]), vise: x.d } },
      { t: `Si l'une est un ${x.d[0]}, l'autre est un ${x.d[1]}, et inversement. On ne sait pas laquelle, mais ces deux chiffres sont pris.`, m: { jaune: x.cases, zone: cases(x.g[0]), vise: x.d } },
      { t: `On les efface donc partout ailleurs dans ${et(x.g.map(groupe))}. ${rouge(x)}`, m: { jaune: x.cases, zone: cases(...x.g), vise: x.d, barre: true } },
    ],
    demande: () => 'Trouve la paire : touche les deux cases qui ont exactement les deux mêmes notes, dans un même groupe.',
    indices: (x) => [`La paire est ${et(x.d)}.`, `Elle est dans ${groupe(x.g[0])}.`],
  },
  cachee: {
    nom: 'La paire cachée', partie: 1, type: 'motif',
    idee: 'C\'est la paire vue à l\'envers. Deux chiffres n\'ont de place que dans les deux mêmes cases. D\'autres notes les cachent, mais elles sont de trop.',
    etapes: (x) => [
      { t: `Dans ${groupe(x.g[0])}, cherche le ${x.d[0]}, puis le ${x.d[1]}. Ils ne sont possibles que dans les deux cases jaunes.`, m: { jaune: x.cases, zone: cases(x.g[0]), vise: x.d } },
      { t: `Ces deux chiffres doivent bien aller quelque part. L'un prend une case jaune, l'autre prend la deuxième.`, m: { jaune: x.cases, zone: cases(x.g[0]), vise: x.d } },
      { t: `Il n'y a plus de place pour autre chose dans ces deux cases. ${rouge(x)} Il reste une paire toute simple.`, m: { jaune: x.cases, zone: cases(x.g[0]), vise: x.d, barre: true } },
    ],
    demande: () => 'Dans un groupe, deux chiffres n\'ont de place que dans les deux mêmes cases. Touche ces deux cases.',
    indices: (x) => [`Elle est dans ${groupe(x.g[0])}.`, `Regarde les ${x.d[0]} et les ${x.d[1]}.`],
  },
  triplet: {
    nom: 'Le triplet', partie: 1, type: 'motif',
    idee: 'La même idée que la paire, avec trois cases et trois chiffres. Le piège : chaque case n\'a pas besoin d\'avoir les trois. Ça marche aussi à quatre, et en version cachée.',
    etapes: (x) => [
      { t: `Dans ${groupe(x.g[0])}, les trois cases jaunes ne contiennent que des ${et(x.d)}. ${x.cases.some((i) => x.d.some((d) => f.voisines[i].some((j) => Number(x.v[j]) === d))) ? 'Elles n\'ont pas toutes les trois, et ça compte quand même.' : ''}`, m: { jaune: x.cases, zone: cases(x.g[0]), vise: x.d } },
      { t: 'Trois cases, trois chiffres : chacune en prend un, et il n\'en reste aucun pour les autres.', m: { jaune: x.cases, zone: cases(x.g[0]), vise: x.d } },
      { t: `On efface ${et(x.d.map((d) => `le ${d}`))} partout ailleurs dans ${et(x.g.map(groupe))}. ${rouge(x)}`, m: { jaune: x.cases, zone: cases(...x.g), vise: x.d, barre: true } },
    ],
    demande: () => 'Trouve le triplet : trois cases d\'un même groupe qui, ensemble, ne contiennent que trois chiffres.',
    indices: (x) => [`Il est dans ${groupe(x.g[0])}.`, `Ses chiffres sont ${et(x.d)}.`],
  },
  xwing: {
    nom: 'Le X-Wing', partie: 2, type: 'motif',
    idee: 'On suit un seul chiffre. S\'il forme un rectangle, avec deux places dans une ligne et les deux mêmes dans une autre, il se bloque lui-même. Le nom vient des diagonales du rectangle, qui dessinent un X.',
    ...poisson(2),
    demande: () => 'Un X-Wing se cache ici. Choisis un chiffre en bas pour ne voir que lui, puis touche les quatre coins du rectangle.',
  },
  ywing: {
    nom: 'Le Y-Wing', autre: 'ou XY-Wing', partie: 2, type: 'motif',
    idee: 'Trois cases à deux notes chacune : un pivot, et deux pinces que le pivot « voit ». Se voir, c\'est être dans la même ligne, la même colonne ou le même bloc.',
    etapes: ({ cases: [p, a, b], d: [x, y, z], ...r }) => {
      const m = { jaune: [p], bleu: [a, b] };
      return [
        { t: `En jaune, le pivot : ${x} ou ${y}. En bleu, les deux pinces : ${ou([x, z])}, et ${ou([y, z])}. Chacune partage un chiffre avec le pivot, et les deux ont le ${z} en commun.`, m: { ...m, vise: [x, y, z] } },
        { t: `Essaie les deux cas. Si le pivot est un ${x}, la pince en ${nomCase(a)} devient un ${z}. S'il est un ${y}, c'est la pince en ${nomCase(b)} qui devient un ${z}.`, m: { ...m, vise: [z] } },
        { t: `Donc une des deux pinces est un ${z}, c'est sûr. Une case qui voit les deux pinces ne peut pas être un ${z}. ${rouge(r)}`, m: { ...m, vise: [z], barre: true } },
      ];
    },
    demande: () => 'Trouve le Y-Wing : touche le pivot et ses deux pinces. Les trois cases ont deux notes chacune.',
    indices: (x) => [`Les trois chiffres sont ${et([...x.d].sort())}.`, `Le pivot contient ${ou(x.d.slice(0, 2))}.`, `Le pivot est en ${nomCase(x.cases[0])}.`],
  },
  xyzwing: {
    nom: 'Le XYZ-Wing', partie: 2, type: 'motif',
    idee: 'Le grand frère du Y-Wing : cette fois, le pivot a trois notes au lieu de deux. Il efface moins de cases, car il faut voir les trois à la fois.',
    etapes: ({ cases: [p, a, b], d: [x, y, z], ...r }) => {
      const m = { jaune: [p], bleu: [a, b] };
      return [
        { t: `En jaune, le pivot : ${ou([x, y, z])}. En bleu, les pinces : ${ou([x, z])}, et ${ou([y, z])}. Le ${z} est dans les trois cases.`, m: { ...m, vise: [x, y, z] } },
        { t: `Si le pivot est un ${x}, la première pince est un ${z}. S'il est un ${y}, la deuxième est un ${z}. Sinon, le pivot est lui-même un ${z}.`, m: { ...m, vise: [z] } },
        { t: `Dans tous les cas, une des trois est un ${z}. Une case qui voit les trois ne peut pas être un ${z}. ${rouge(r)}`, m: { ...m, vise: [z], barre: true } },
      ];
    },
    demande: () => 'Trouve le XYZ-Wing : un pivot à trois notes, et deux pinces à deux notes. Touche les trois cases.',
    indices: (x) => [`Les trois chiffres sont ${et([...x.d].sort())}.`, `Le pivot est en ${nomCase(x.cases[0])}.`],
  },
  swordfish: {
    nom: 'Le Swordfish', autre: 'ou espadon', partie: 2, type: 'motif',
    idee: 'Un X-Wing à trois lignes au lieu de deux. Le même chiffre, dans trois lignes, n\'a de place que dans trois colonnes. Chaque ligne peut n\'en utiliser que deux. Ça marche aussi en échangeant lignes et colonnes.',
    ...poisson(3),
    demande: (x) => `Trouve le Swordfish : choisis un chiffre en bas pour ne voir que lui, puis touche ses ${x.cases.length} cases.`,
  },
  coloriage: {
    nom: 'Le coloriage', partie: 2, type: 'cible',
    idee: 'On suit un seul chiffre. Quand il n\'a que deux places dans un groupe, c\'est l\'une ou l\'autre. En enchaînant ces duos, on obtient deux couleurs : l\'une est vraie, l\'autre est fausse.',
    etapes: (x) => [
      { t: `Suis la chaîne des ${x.d[0]}, d'une couleur à l'autre. À chaque maillon, une jaune et une bleue sont les deux seules places du ${x.d[0]} dans leur ligne, leur colonne ou leur bloc.`, m: { jaune: x.cases, bleu: x.autres, vise: x.d } },
      { t: `Alors soit toutes les jaunes sont des ${x.d[0]}, soit toutes les bleues. On ne sait pas encore lesquelles.`, m: { jaune: x.cases, bleu: x.autres, vise: x.d } },
      { t: `Une autre case qui voit une jaune et une bleue voit forcément un ${x.d[0]}, donc elle n'en est pas un. ${rouge(x)}`, m: { jaune: x.cases, bleu: x.autres, vise: x.d, barre: true } },
    ],
    demande: (x) => `La chaîne des ${x.d[0]} est déjà coloriée. Touche une case, hors de la chaîne, qui ne peut pas être un ${x.d[0]}.`,
    indices: (x) => [`Cherche un ${x.d[0]} qui voit à la fois une case jaune et une case bleue.`],
  },
};
export const PARTIES = ['Pour commencer', 'Avec les notes', 'Pour les grilles Expert'];
