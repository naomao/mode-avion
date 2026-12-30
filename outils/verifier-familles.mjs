// Contrôle les grilles de « Les quatre familles » : node outils/verifier-familles.mjs
// Pour chaque grille : 16 mots différents, et un seul rangement possible malgré les pièges.
import { GRILLES } from '../jeux/familles/grilles.js';

let erreurs = 0;
const dire = (id, t) => { erreurs++; console.log(`Grille ${id} : ${t}`); };
if (new Set(GRILLES.map((g) => g.id)).size !== GRILLES.length) dire('?', 'numéro en double');

for (const { id, familles, pieges } of GRILLES) {
  const mots = familles.flatMap((f, k) => f.mots.map((m) => [m, k]));
  if (familles.length !== 4 || familles.some((f) => f.mots.length !== 4)) dire(id, 'il faut 4 familles de 4');
  if (new Set(mots.map(([m]) => m.toLowerCase())).size !== 16) dire(id, 'mot en double');
  for (const [m, l] of Object.entries(pieges)) {
    const k = mots.find(([x]) => x === m)?.[1];
    if (k === undefined || l.includes(k) || l.some((x) => !familles[x])) dire(id, `piège mal déclaré : ${m}`);
  }
  if (!Object.keys(pieges).length) dire(id, 'aucun piège');
  for (const [m] of mots) if (Math.max(...m.split(/[ -]/).map((x) => x.length)) > 11) dire(id, `mot trop long pour l'écran : ${m}`);
  const place = [0, 0, 0, 0];
  const compter = (i) => {
    if (i === 16) return 1;
    let n = 0;
    for (const k of [mots[i][1], ...(pieges[mots[i][0]] || [])]) if (place[k] < 4) { place[k]++; n += compter(i + 1); place[k]--; }
    return n;
  };
  const n = compter(0); if (n !== 1) dire(id, `${n} rangements possibles`);
}
console.log(erreurs ? `${erreurs} problème(s)` : `${GRILLES.length} grilles, tout est bon`);
process.exitCode = erreurs ? 1 : 0;
