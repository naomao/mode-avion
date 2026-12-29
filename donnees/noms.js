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

const index = new Map();
for (const p of PAYS) {
  for (const nom of [p.fr, p.en, ...p.langue, ...p.variantes]) index.set(simplifier(nom), p);
}
const cles = [...index.keys()];

// Le pays qui correspond exactement au texte tapé, sinon null.
export function trouver(texte) {
  return index.get(simplifier(texte)) || null;
}

// Pays différents dont un nom continue le texte tapé (« niger » → Nigeria).
// S'il y en a, le jeu attend un court instant avant de valider.
export function suitesPossibles(texte) {
  const s = simplifier(texte);
  const pays = index.get(s);
  if (!pays) return [];
  return [...new Set(cles.filter((c) => c !== s && c.startsWith(s)).map((c) => index.get(c)))]
    .filter((p) => p !== pays);
}

export function capitaleJuste(pays, texte) {
  const s = simplifier(texte);
  return [pays.capitale, ...pays.capitalesAcceptees].some((c) => simplifier(c) === s);
}
