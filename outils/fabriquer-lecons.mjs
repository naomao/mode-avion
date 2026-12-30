// Fabrique jeux/sudoku/theorie/exercices.js : pour chaque technique, un exemple puis cinq exercices.
// Lancer : node outils/fabriquer-lecons.mjs (une minute environ)
//
// Chaque grille vient d'un vrai sudoku à solution unique, avancé jusqu'au moment où les chiffres
// faciles sont épuisés. Les notes sont toutes les possibilités, sans rien d'effacé avant : ce que
// Naomi voit suffit pour comprendre. La technique n'apparaît qu'une seule fois dans la grille.
import { writeFileSync } from 'node:fs';
import { FORMES, essayer, solutions } from '../jeux/sudoku/moteur.js';

const f = FORMES.classique; const NEUF = [1, 2, 3, 4, 5, 6, 7, 8, 9]; const PAR = 6; const DUREE = 50000;
const bit = (d) => 1 << (d - 1);
const liste = (m) => NEUF.filter((d) => m & bit(d));
const taille = (m) => liste(m).length;
const voit = (a, b) => f.estVoisine[a].has(b);
const notes = (v) => v.map((n, i) => (n ? 0 : NEUF.filter((d) => !f.voisines[i].some((j) => v[j] === d)).reduce((s, d) => s | bit(d), 0)));
function* combi(l, n, k = 0) { if (!n) { yield []; return; } for (let i = k; i <= l.length - n; i++) for (const r of combi(l, n - 1, i + 1)) yield [l[i], ...r]; }
const perdent = (c, cases, m) => cases.filter((i) => c[i] & m).map((i) => [i, liste(c[i] & m)]);
const tri = (l) => [...l].sort((a, b) => a - b);

// Chaque chercheur rend toutes les figures, même celles qui n'effacent rien (e vide).
const CHERCHER = {
  coince(c) {
    const r = [];
    f.groupes.forEach((a, ia) => f.groupes.forEach((b, ib) => {
      if (ia === ib || (ia < 18 && ib < 18)) return;
      for (const d of NEUF) {
        const cases = a.filter((i) => c[i] & bit(d));
        if (cases.length > 1 && cases.every((i) => b.includes(i))) r.push({ cases, d: [d], g: [ia, ib], e: perdent(c, b.filter((i) => !a.includes(i)), bit(d)) });
      }
    }));
    return r;
  },
  nus(c, n) {
    const r = [];
    for (const g of f.groupes) for (const cases of combi(g.filter((i) => c[i] && taille(c[i]) <= n), n)) {
      const m = cases.reduce((s, i) => s | c[i], 0); if (taille(m) !== n) continue;
      const gs = f.groupes.map((_, k) => k).filter((k) => cases.every((i) => f.groupes[k].includes(i)));
      const autour = [...new Set(gs.flatMap((k) => f.groupes[k]))].filter((i) => !cases.includes(i));
      r.push({ cases, d: liste(m), g: gs, e: perdent(c, autour, m) });
    }
    return r;
  },
  paire: (c) => CHERCHER.nus(c, 2),
  triplet: (c) => CHERCHER.nus(c, 3),
  cachee(c) {
    const r = [];
    f.groupes.forEach((g, k) => {
      for (const [a, b] of combi(NEUF, 2)) {
        const ca = g.filter((i) => c[i] & bit(a)); const cb = g.filter((i) => c[i] & bit(b));
        if (ca.length === 2 && String(ca) === String(cb)) r.push({ cases: ca, d: [a, b], g: [k], e: perdent(c, ca, 511 & ~bit(a) & ~bit(b)) });
      }
    });
    return r;
  },
  poisson(c, n) {
    const r = [];
    for (const [B, T, base] of [[f.lignes, f.colonnes, 0], [f.colonnes, f.lignes, 9]]) for (const d of NEUF) {
      const u = B.map((g, k) => [k, g.map((i, p) => (c[i] & bit(d) ? p : -1)).filter((p) => p >= 0)]).filter(([, l]) => l.length > 1 && l.length <= n);
      for (const k of combi(u, n)) {
        const p = tri(new Set(k.flatMap(([, l]) => l))); if (p.length !== n) continue;
        const cases = k.flatMap(([b, l]) => l.map((x) => B[b][x])); const lignes = k.map(([b]) => b);
        r.push({ cases, d: [d], g: [...lignes.map((x) => base + x), ...p.map((x) => 9 - base + x)], e: perdent(c, p.flatMap((x) => T[x].filter((_, y) => !lignes.includes(y))), bit(d)) });
      }
    }
    return r;
  },
  xwing: (c) => CHERCHER.poisson(c, 2),
  swordfish: (c) => CHERCHER.poisson(c, 3),
  // cases : le pivot d'abord. d : les deux chiffres du pivot, puis celui qu'on efface.
  ywing(c) {
    const r = [];
    c.forEach((m, p) => {
      if (taille(m) !== 2) return; const [x, y] = liste(m);
      for (const a of f.voisines[p]) for (const b of f.voisines[p]) for (const z of NEUF) {
        if (z !== x && z !== y && c[a] === (bit(x) | bit(z)) && c[b] === (bit(y) | bit(z))) r.push({ cases: [p, a, b], d: [x, y, z], e: perdent(c, f.voisines[a].filter((i) => i !== p && voit(i, b)), bit(z)) });
      }
    });
    return r;
  },
  xyzwing(c) {
    const r = [];
    c.forEach((m, p) => {
      if (taille(m) !== 3) return;
      for (const z of liste(m)) {
        const [x, y] = liste(m & ~bit(z));
        for (const a of f.voisines[p]) for (const b of f.voisines[p]) if (c[a] === (bit(x) | bit(z)) && c[b] === (bit(y) | bit(z))) r.push({ cases: [p, a, b], d: [x, y, z], e: perdent(c, f.voisines[a].filter((i) => voit(i, b) && voit(i, p)), bit(z)) });
      }
    });
    return r;
  },
  // cases : une couleur ; autres : l'autre couleur.
  coloriage(c) {
    const r = [];
    for (const d of NEUF) {
      const liens = new Map();
      for (const g of f.groupes) { const l = g.filter((i) => c[i] & bit(d)); if (l.length === 2) for (const [a, b] of [l, [...l].reverse()]) liens.set(a, [...(liens.get(a) || []), b]); }
      const vues = new Set();
      for (const s of liens.keys()) {
        if (vues.has(s)) continue; const k = new Map([[s, 0]]); const pile = [s];
        while (pile.length) { const a = pile.pop(); vues.add(a); for (const b of liens.get(a)) if (!k.has(b)) { k.set(b, 1 - k.get(a)); pile.push(b); } }
        const [A, B] = [0, 1].map((x) => tri([...k.keys()].filter((i) => k.get(i) === x)));
        if ([A, B].some((l) => l.some((a) => l.some((b) => voit(a, b))))) continue; // autre règle du coloriage, pas montrée ici
        r.push({ cases: A, autres: B, d: [d], e: perdent(c, [...c.keys()].filter((i) => !k.has(i) && A.some((a) => voit(a, i)) && B.some((b) => voit(b, i))), bit(d)) });
      }
    }
    return r;
  },
};
const FIGURES = ['coince', 'paire', 'cachee', 'triplet', 'xwing', 'ywing', 'xyzwing', 'swordfish', 'coloriage'];

const cle = (x) => tri(x.cases).join();
// Une figure utile et une seule ; rend null sinon.
function seule(t, c) {
  const toutes = new Map(CHERCHER[t](c).map((x) => [`${cle(x)}:${x.d}`, x])); const utiles = [...toutes.values()].filter((x) => x.e.length);
  const x = utiles[0]; if (!x || new Set(utiles.map(cle)).size !== 1 || (t !== 'coince' && utiles.length > 1)) return null;
  if (utiles.length > 1) return null;
  if (t !== 'coince' && t !== 'coloriage' && toutes.size > 1) return null; // pas de figure inutile qui prêterait à confusion
  if (t === 'triplet' && [...combi(x.cases, 2)].some(([a, b]) => c[a] === c[b] && taille(c[a]) === 2)) return null;
  if (t === 'swordfish' && CHERCHER.xwing(c).some((w) => w.d[0] === x.d[0])) return null;
  if (t === 'coloriage' && (x.cases.length + x.autres.length < 4 || x.cases.length + x.autres.length > 8)) return null;
  return x;
}

const trouves = Object.fromEntries(['place', 'choix', ...FIGURES].map((t) => [t, []]));
const ajouter = (t, v, x, poids) => { trouves[t].push({ v: v.join(''), ...x, poids }); trouves[t].sort((a, b) => a.poids - b.poids); trouves[t].length = Math.min(60, trouves[t].length); };

const fin = Date.now() + DUREE; let grilles = 0;
while (Date.now() < fin) {
  const g = essayer('classique', ['moyen', 'difficile', 'expert'][grilles % 3]); if (!g) continue; grilles++;
  const v = [...g.donnee].map(Number); const sol = [...g.solution].map(Number); let c; let tour = 0;
  for (;;) {
    c = notes(v); const poser = [];
    for (const [k, b] of f.blocs.entries()) for (const d of NEUF) {
      const p = b.filter((i) => c[i] & bit(d)); const vides = b.filter((i) => !v[i]).length;
      if (p.length === 1) { poser.push(p[0]); if (!tour && vides >= 5 && taille(c[p[0]]) > 1) ajouter('place', v, { cases: p, d: [d], g: [18 + k] }, -vides * 10 - v.filter((n) => !n).length); }
    }
    c.forEach((m, i) => { if (taille(m) === 1) { poser.push(i); if (!poser.some((j) => j !== i && f.estVoisine[i].has(j))) ajouter('choix', v, { cases: [i], d: liste(m) }, -f.voisines[i].filter((j) => !v[j]).length + Math.random()); } });
    for (const h of f.groupes) for (const d of NEUF) { const p = h.filter((i) => c[i] & bit(d)); if (p.length === 1) poser.push(p[0]); }
    if (!poser.length) break;
    for (const i of poser) v[i] = sol[i]; tour++;
  }
  if (!v.includes(0)) continue;
  const poids = c.reduce((s, m) => s + taille(m), 0);
  for (const t of FIGURES) { const x = seule(t, c); if (x) ajouter(t, v, x, poids); }
}

const sortie = {};
for (const [t, l] of Object.entries(trouves)) {
  const pris = [];
  // Les plus lisibles, jamais deux fois la même grille.
  for (const x of l) if (pris.length < PAR && !pris.some((y) => y.v === x.v)) pris.push(x);
  if (pris.length < PAR) throw new Error(`${t} : seulement ${pris.length} grilles`);
  for (const x of pris) {
    const s = solutions(f, [...x.v].map(Number)); if (s.length !== 1) throw new Error('solution pas unique');
    if ((x.e || []).some(([i, ds]) => ds.includes(s[0][i]))) throw new Error(`${t} efface un bon chiffre`);
  }
  console.log(t, pris.map((x) => x.poids | 0).join(' '), 'sur', l.length);
  sortie[t] = pris.map(({ poids, ...x }) => x);
}
console.log(grilles, 'grilles');
const lignes = Object.entries(sortie).map(([t, l]) => `  ${t}: [\n${l.map((x) => `    ${JSON.stringify(x)},\n`).join('')}  ],\n`).join('');
writeFileSync(new URL('../jeux/sudoku/theorie/exercices.js', import.meta.url), `// Fabriqué par outils/fabriquer-lecons.mjs, ne pas modifier à la main.
// v : la grille ; cases : la figure ; d : ses chiffres ; g : lignes 0-8, colonnes 9-17, blocs 18-26 ; e : [case, chiffres effacés]
export const EXERCICES = {\n${lignes}};\n`);
