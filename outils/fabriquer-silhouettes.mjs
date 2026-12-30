// Fabrique donnees/silhouettes.js. À relancer seulement si la carte ou la liste des pays change :
//   npm install --prefix <dossier> world-atlas@2 d3-geo@3 d3-geo-projection@4 topojson-client@3 world-countries@5
//   node outils/fabriquer-silhouettes.mjs <dossier>
// Chaque pays est dessiné à part, sans la déformation d'une carte du monde, le nord en haut.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const ici = new URL('..', import.meta.url);
const lire = (f) => readFileSync(new URL(f, ici), 'utf8');
const { PAYS } = await import('data:text/javascript,' + encodeURIComponent(lire('donnees/pays.js')));
const requis = createRequire(resolve(process.argv[2], 'x.js'));
const { geoArea, geoCentroid, geoAzimuthalEqualArea, geoContains } = requis('d3-geo');
const { geoMiller } = requis('d3-geo-projection');
const { feature, merge } = requis('topojson-client');
const VOISINS = new Map(requis('world-countries').map((p) => [p.cca3, p]));

// La même projection que fabriquer-carte.mjs, pour situer le pays sur la carte des jeux.
const LARGEUR = 20000;
const miller = geoMiller().rotate([-11, 0]).precision(0).scale(LARGEUR / (2 * Math.PI)).translate([LARGEUR / 2, 11000]);
// Un bout de Sibérie passe tout juste de l'autre côté de la coupure : on le remet avec le reste.
const surCarte = (q, centre) => { const [x, y] = miller(q); return [x + LARGEUR * Math.round((centre - x) / LARGEUR), y]; };

// Impossibles à reconnaître : poussières d'îles, ou presque un simple rond.
const ECARTES = ['VA', 'MC', 'SM', 'NR', 'TV', 'KI', 'MV', 'MH', 'FM', 'PW', 'SC', 'TO'];
// Reconnaissables mais très durs : ils ont leur propre terrain, à part.
const MINUSCULES = ['AD', 'LI', 'MT', 'SG', 'BH', 'ST', 'AG', 'BB', 'DM', 'GD', 'KN', 'LC', 'VC'];
// Zones que les 197 pays englobent, comme sur la carte.
const RATTACHES = { Somaliland: 'SO', 'N. Cyprus': 'CY', 'Cyprus U.N. Buffer Zone': 'CY', Dhekelia: 'CY', Akrotiri: 'CY', Kosovo: 'XK', Baikonur: 'KZ', 'USNB Guantanamo Bay': 'CU' };
const CRIMEE = [34.2, 45.2]; // l'ONU la compte en Ukraine, Natural Earth la dessine en Russie
// Écart maximal entre un morceau et le reste, en part de la taille du pays. Au-delà, il n'est pas dessiné (îles lointaines, outre-mer).
const ECART = 0.2;
// Archipels à garder entiers, et États-Unis sans l'Alaska ni Hawaï, Norvège sans le Svalbard.
const ECARTS = { CV: 3, KM: 3, GQ: 1, ST: 5, AG: 3, BS: 2, GD: 3, VC: 3, TT: 1, MY: 1, PS: 1, IT: 0.5, SB: 3, VU: 3, FJ: 0.6, US: 0.05, NO: 0.05, KR: 0.05 };

const atlas = JSON.parse(readFileSync(resolve(process.argv[2], 'node_modules/world-atlas/countries-10m.json')));
const parNum = new Map(PAYS.filter((p) => p.num).map((p) => [p.num, p.code]));
const groupes = new Map();
for (const g of atlas.objects.countries.geometries) {
  const cle = RATTACHES[g.properties.name] || parNum.get(g.id);
  if (cle) groupes.set(cle, [...(groupes.get(cle) || []), g]);
}
const polys = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);
const morceaux = new Map([...groupes].map(([c, geos]) => [c, polys(geos.length > 1 ? merge(atlas, geos) : feature(atlas, geos[0]).geometry)]));
const crimee = morceaux.get('RU').filter((p) => geoContains({ type: 'Polygon', coordinates: p }, CRIMEE));
if (crimee.length !== 1) throw new Error('Crimée introuvable');
morceaux.set('RU', morceaux.get('RU').filter((p) => p !== crimee[0]));
morceaux.get('UA').push(crimee[0]);

const boite = (pts) => pts.reduce(([a, b, c, d], [x, y]) => [Math.min(a, x), Math.min(b, y), Math.max(c, x), Math.max(d, y)], [Infinity, Infinity, -Infinity, -Infinity]);
const aire = (a) => { let s = 0; for (let i = 0, j = a.length - 1; i < a.length; j = i++) s += (a[j][0] - a[i][0]) * (a[j][1] + a[i][1]); return Math.abs(s / 2); };
// Distance entre deux boîtes.
const loin = (a, b) => Math.hypot(Math.max(0, a[0] - b[2], b[0] - a[2]), Math.max(0, a[1] - b[3], b[1] - a[3]));

// Enlève les points inutiles (Douglas-Peucker), à « tol » près.
function alleger(pts, tol) {
  const garde = new Uint8Array(pts.length); const pile = [[0, pts.length - 1]]; garde[0] = garde[pts.length - 1] = 1;
  while (pile.length) {
    const [a, b] = pile.pop(); let max = tol; let k = 0; const [ax, ay] = pts[a]; const dx = pts[b][0] - ax; const dy = pts[b][1] - ay; const n = dx * dx + dy * dy;
    for (let i = a + 1; i < b; i++) {
      const t = n ? Math.max(0, Math.min(1, ((pts[i][0] - ax) * dx + (pts[i][1] - ay) * dy) / n)) : 0;
      const d = Math.hypot(pts[i][0] - ax - t * dx, pts[i][1] - ay - t * dy);
      if (d > max) { max = d; k = i; }
    }
    if (k) { garde[k] = 1; pile.push([a, k], [k, b]); }
  }
  return pts.filter((_, i) => garde[i]);
}
function tracer(anneaux) {
  return anneaux.map((a) => {
    let [x, y] = a[0].map(Math.round); let s = `M${x} ${y}l`; let n = 0;
    for (const p of a.slice(1, -1)) {
      const dx = Math.round(p[0]) - x; const dy = Math.round(p[1]) - y; if (!dx && !dy) continue;
      s += (n++ && dx >= 0 ? ' ' : '') + dx + (dy >= 0 ? ' ' : '') + dy; x += dx; y += dy;
    }
    return n > 1 ? s + 'z' : '';
  }).join('');
}

// Une image de 64 sur 64, pour comparer les formes entre elles.
const N = 64;
function masque(anneaux, l, h) {
  const m = new Uint8Array(N * N); const ox = (1000 - l) / 2; const oy = (1000 - h) / 2;
  for (let j = 0; j < N; j++) {
    const y = (j + 0.5) * 1000 / N - oy; const xs = [];
    for (const a of anneaux) for (let i = 0, k = a.length - 1; i < a.length; k = i++) if ((a[i][1] > y) !== (a[k][1] > y)) xs.push((a[k][0] - a[i][0]) * (y - a[i][1]) / (a[k][1] - a[i][1]) + a[i][0]);
    xs.sort((p, q) => p - q);
    for (let i = 0; i < xs.length; i += 2) for (let c = 0; c < N; c++) { const x = (c + 0.5) * 1000 / N - ox; if (x > xs[i] && x < xs[i + 1]) m[j * N + c] = 1; }
  }
  return m;
}
const commun = (a, b) => { let et = 0; let ou = 0; for (let i = 0; i < a.length; i++) { et += a[i] & b[i]; ou += a[i] | b[i]; } return et / ou; };

const S = {}; const masques = {};
for (const p of PAYS) {
  if (ECARTES.includes(p.code)) continue;
  const tous = morceaux.get(p.code).map((c) => ({ c, a: geoArea({ type: 'Polygon', coordinates: c }) })).sort((a, b) => b.a - a.a);
  const [lon, lat] = geoCentroid({ type: 'Polygon', coordinates: tous[0].c });
  const proj = geoAzimuthalEqualArea().rotate([-lon, -lat]).precision(0).scale(1000).translate([0, 0]);
  for (const m of tous) { m.p = m.c.map((a) => a.map((q) => proj(q))); m.b = boite(m.p[0]); }
  const [x0, y0, x1, y1] = tous[0].b; const taille = Math.hypot(x1 - x0, y1 - y0);
  const gardes = [tous[0]]; let reste = tous.slice(1);
  for (let bouge = true; bouge;) {
    bouge = false;
    reste = reste.filter((m) => { if (!gardes.some((g) => loin(g.b, m.b) <= taille * (ECARTS[p.code] ?? ECART))) return true; gardes.push(m); bouge = true; return false; });
  }
  const b = boite(gardes.flatMap((m) => m.p[0])); const k = 1000 / Math.max(b[2] - b[0], b[3] - b[1]);
  const place = ([x, y]) => [(x - b[0]) * k, (y - b[1]) * k];
  const anneaux = gardes.flatMap((m) => m.p.map((a) => a.map(place))).filter((a) => aire(a) > 12).map((a) => alleger(a, 1.6)).filter((a) => a.length > 3);
  const l = Math.round((b[2] - b[0]) * k); const h = Math.round((b[3] - b[1]) * k);
  masques[p.code] = masque(anneaux, l, h);
  S[p.code] = { d: tracer(anneaux), l, h, z: boite(gardes.flatMap((m) => m.c[0]).map((q) => surCarte(q, miller([lon, lat])[0]))).map(Math.round) };
  const hors = reste.reduce((s, m) => s + m.a, 0) / tous.reduce((s, m) => s + m.a, 0);
  if (hors > 0.003) console.log(p.fr, `: ${(hors * 100).toFixed(1)} % non dessiné`);
}
for (const p of PAYS) {
  const s = S[p.code]; if (!s) continue;
  const frontieres = [...VOISINS.values()].find((v) => v.cca2 === p.code).borders.map((c) => VOISINS.get(c)?.cca2);
  s.v = PAYS.filter((q) => frontieres.includes(q.code)).map((q) => q.code).join(' ');
  // Les plus ressemblants, avec un avantage à la même région et au même continent.
  s.p = PAYS.filter((q) => q !== p && S[q.code] && MINUSCULES.includes(q.code) === MINUSCULES.includes(p.code)).map((q) => [q.code, commun(masques[p.code], masques[q.code]) + (q.region === p.region ? 0.25 : 0) + (q.continent === p.continent ? 0.15 : 0)])
    .sort((a, b) => b[1] - a[1]).slice(0, 8).map(([c]) => c).join(' ');
}
writeFileSync(new URL('donnees/silhouettes.js', ici), `// Fabriqué par outils/fabriquer-silhouettes.mjs, ne pas modifier à la main.
// Tracés : Natural Earth (domaine public), via world-atlas (ISC). Frontières : world-countries (ODbL).
// d : tracé, l et h : largeur et hauteur, z : place sur donnees/carte.js [x0,y0,x1,y1], v : voisins, p : pays qui ressemblent.
// Pays absents, impossibles à reconnaître : ${ECARTES.join(', ')}.
export const MINUSCULES = ${JSON.stringify(MINUSCULES)};
export const SILHOUETTES = {
${Object.entries(S).map(([c, s]) => ` ${c}:${JSON.stringify(s)}`).join(',\n')}
};
`);
console.log(Object.keys(S).length, 'silhouettes,', JSON.stringify(S).length, 'caractères');
