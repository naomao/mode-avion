// Règles de saisie communes à tous les jeux de géographie.
import { PAYS } from './pays.js';

const LETTRES = { œ: 'oe', æ: 'ae', ß: 'ss', ø: 'o', đ: 'd', ł: 'l', ı: 'i', ə: 'e', ɣ: 'gh' };
const ARTICLES = /^(?:l['’]\s*|(?:le|la|les|the)\s+)/;

// « Les Émirats Arabes-Unis » → « emiratsarabesunis »
export function simplifier(texte) {
  return texte.toLowerCase().trim()
    .replace(ARTICLES, '')
    .normalize('NFD').replace(/[\u02b0-\u036f]/g, '')
    .replace(/[œæßøđłıəɣ]/g, (c) => LETTRES[c])
    .split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean)
    .map((mot) => (mot === 'st' ? 'saint' : mot === 'ste' ? 'sainte' : mot === 'rep' ? 'republique' : mot))
    .filter((mot) => mot !== 'et' && mot !== 'and')
    .join('');
}

// Rapproche les orthographes qui se prononcent pareil : h oublié ou déplacé, lettre
// doublée ou non, ou / u, y / i, k / c / qu, z / s… « Bouthan » et « Bhoutan » → « butan ».
export function aLOreille(texte) {
  return simplifier(texte)
    .replace(/tch|ch|sh/g, 'x').replace(/ph/g, 'f').replace(/h/g, '')
    .replace(/ou|oo/g, 'u').replace(/y/g, 'i').replace(/dj/g, 'j')
    .replace(/c(?=[ei])/g, 's').replace(/qu(?=[aeio])|ck|[cq]/g, 'k').replace(/z/g, 's')
    .replace(/n(?=[bp])/g, 'm').replace(/(.)\1+/gu, '$1');
}

const index = new Map();
const oreille = new Map(); // null : deux pays se prononcent pareil, on n'accepte que l'orthographe exacte
for (const p of PAYS) {
  for (const nom of [p.fr, p.en, ...p.langue, ...p.variantes]) {
    index.set(simplifier(nom), p);
    const o = aLOreille(nom);
    if (o.length < 4) continue; // « US », « BiH »… trop courts pour deviner
    oreille.set(o, oreille.has(o) && oreille.get(o) !== p ? null : p);
  }
}
const cles = [...index.keys()];
const clesOreille = [...oreille.keys()];

// Le pays qui correspond au texte tapé, petites fautes comprises, sinon null.
export function trouver(texte) {
  const s = simplifier(texte);
  if (index.has(s)) return index.get(s);
  const p = oreille.get(aLOreille(texte));
  // « Érythré » : le vrai nom est en train d'être tapé, on attend sa dernière lettre.
  return p && !cles.some((c) => index.get(c) === p && c.startsWith(s)) ? p : null;
}

// Pays différents dont un nom continue le texte tapé (« niger » → Nigeria).
// S'il y en a, le jeu attend un court instant avant de valider.
export function suitesPossibles(texte) {
  const pays = trouver(texte);
  if (!pays) return [];
  const s = simplifier(texte); const o = aLOreille(texte);
  return [...new Set([
    ...cles.filter((c) => c !== s && c.startsWith(s)).map((c) => index.get(c)),
    ...clesOreille.filter((c) => c !== o && c.startsWith(o)).map((c) => oreille.get(c)),
  ])].filter((p) => p && p !== pays);
}

export function capitaleJuste(pays, texte) {
  const s = simplifier(texte);
  return [pays.capitale, ...pays.capitalesAcceptees].some((c) => simplifier(c) === s);
}
