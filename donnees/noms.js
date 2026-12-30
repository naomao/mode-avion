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

/* ---------- Petites fautes ---------- */

// Nombre de lettres en trop, oubliées, remplacées ou échangées avec leur voisine.
export function ecart(a, b) {
  let avant = []; let ligne = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const n = [i];
    for (let j = 1; j <= b.length; j++) {
      n[j] = Math.min(ligne[j] + 1, n[j - 1] + 1, ligne[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) n[j] = Math.min(n[j], avant[j - 2] + 1);
    }
    avant = ligne; ligne = n;
  }
  return ligne[b.length];
}
const tolerance = (n) => (n < 5 ? 0 : n < 9 ? 1 : 2);

// noms : [nom, code du pays]. Rend une fonction qui donne les codes des pays correspondant au
// texte tapé (plusieurs si la même ville vaut pour deux pays), ou une liste vide.
// fini : vrai avec Entrée. Sinon le nom est peut-être encore en train d'être tapé, et on attend.
export function chercheur(noms) {
  const exact = new Map(); const son = new Map();
  const ranger = (m, cle, code) => { if (!m.has(cle)) m.set(cle, new Set()); m.get(cle).add(code); };
  for (const [nom, code] of noms) {
    ranger(exact, simplifier(nom), code);
    const o = aLOreille(nom); if (o.length >= 4) ranger(son, o, code);
  }
  const tous = [...exact];
  return (texte, fini = false) => {
    const s = simplifier(texte);
    if (!s) return [];
    if (exact.has(s)) return [...exact.get(s)];
    const suites = fini ? [] : tous.filter(([cle]) => cle.startsWith(s));
    const o = son.get(aLOreille(texte));
    if (o) return suites.some(([, codes]) => [...codes].some((c) => o.has(c))) ? [] : [...o];
    if (suites.length) return [];
    let mieux = 3; let trouves = [];
    for (const [cle, codes] of tous) {
      const max = s.length < 5 ? 0 : tolerance(cle.length);
      if (!max || Math.abs(s.length - cle.length) > max) continue;
      const d = ecart(s, cle);
      if (d > max || d > mieux) continue;
      if (d < mieux) { mieux = d; trouves = []; }
      trouves.push(codes);
    }
    // À égalité entre deux noms de pays différents, on ne devine pas.
    return trouves.length ? [...trouves[0]].filter((c) => trouves.every((t) => t.has(c))) : [];
  };
}

export const chercherPays = chercheur(PAYS.flatMap((p) => [p.fr, p.en, ...p.langue, ...p.variantes].map((n) => [n, p.code])));
export const chercherCapitale = chercheur(PAYS.flatMap((p) => [p.capitale, ...p.capitalesAcceptees].map((n) => [n, p.code])));
