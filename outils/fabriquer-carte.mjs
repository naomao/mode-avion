// Fabrique donnees/carte.js. À relancer seulement si la carte ou la liste des pays change :
//   npm install --prefix <dossier> world-atlas@2 d3-geo@3 d3-geo-projection@4 topojson-client@3 topojson-server@3 topojson-simplify@3
//   node outils/fabriquer-carte.mjs <dossier>
// L'appli n'utilise aucun de ces paquets : la carte est entièrement calculée ici.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const ici = new URL('..', import.meta.url);
const lire = (f) => readFileSync(new URL(f, ici), 'utf8');
const { PAYS, REGIONS, CONTINENTS } = await import('data:text/javascript,' + encodeURIComponent(lire('donnees/pays.js')));
const requis = createRequire(resolve(process.argv[2], 'x.js'));
const { geoArea, geoPath, geoContains } = requis('d3-geo');
const { geoMiller, geoProject } = requis('d3-geo-projection');
const { feature, merge } = requis('topojson-client');
const { topology } = requis('topojson-server');
const { presimplify, simplify } = requis('topojson-simplify');

const LARGEUR = 20000;
// Coupure à 169° ouest : ni la Russie ni l'Océanie ne sont coupées en deux.
const projection = geoMiller().rotate([-11, 0]).precision(0).scale(LARGEUR / (2 * Math.PI)).translate([LARGEUR / 2, 11000]);
const point = (lon, lat) => projection([lon, lat]).map(Math.round);

const TERRITOIRES = {
  'N. Mariana Is.': 'Îles Mariannes du Nord (États-Unis)', 'U.S. Virgin Is.': 'Îles Vierges américaines', 'Guam': 'Guam (États-Unis)',
  'American Samoa': 'Samoa américaines', 'Puerto Rico': 'Porto Rico (États-Unis)', 'S. Geo. and the Is.': 'Géorgie du Sud (Royaume-Uni)',
  'Br. Indian Ocean Ter.': 'Territoire britannique de l\'océan Indien', 'Saint Helena': 'Sainte-Hélène (Royaume-Uni)', 'Pitcairn Is.': 'Îles Pitcairn (Royaume-Uni)',
  'Anguilla': 'Anguilla (Royaume-Uni)', 'Falkland Is.': 'Îles Malouines (Royaume-Uni)', 'Cayman Is.': 'Îles Caïmans (Royaume-Uni)', 'Bermuda': 'Bermudes (Royaume-Uni)',
  'British Virgin Is.': 'Îles Vierges britanniques', 'Turks and Caicos Is.': 'Îles Turques-et-Caïques (Royaume-Uni)', 'Montserrat': 'Montserrat (Royaume-Uni)',
  'Jersey': 'Jersey', 'Guernsey': 'Guernesey', 'Isle of Man': 'Île de Man', 'Niue': 'Niue (associé à la Nouvelle-Zélande)', 'Cook Is.': 'Îles Cook (associées à la Nouvelle-Zélande)',
  'Aruba': 'Aruba (Pays-Bas)', 'Curaçao': 'Curaçao (Pays-Bas)', 'W. Sahara': 'Sahara occidental', 'St. Pierre and Miquelon': 'Saint-Pierre-et-Miquelon (France)',
  'Wallis and Futuna Is.': 'Wallis-et-Futuna (France)', 'St-Martin': 'Saint-Martin (France)', 'St-Barthélemy': 'Saint-Barthélemy (France)', 'Fr. Polynesia': 'Polynésie française',
  'New Caledonia': 'Nouvelle-Calédonie (France)', 'Fr. S. Antarctic Lands': 'Terres australes françaises', 'Åland': 'Åland (Finlande)', 'Greenland': 'Groenland (Danemark)',
  'Faeroe Is.': 'Îles Féroé (Danemark)', 'Macao': 'Macao (Chine)', 'Hong Kong': 'Hong Kong (Chine)', 'Indian Ocean Ter.': 'Territoires australiens de l\'océan Indien',
  'Heard I. and McDonald Is.': 'Îles Heard-et-MacDonald (Australie)', 'Norfolk Island': 'Île Norfolk (Australie)', 'Siachen Glacier': 'Glacier du Siachen', 'Sint Maarten': 'Saint-Martin (Pays-Bas)',
};
// Zones que les 197 pays englobent : on suit la liste de l'ONU.
const RATTACHES = { 'Somaliland': 'SO', 'N. Cyprus': 'CY', 'Kosovo': 'XK' };
// Petits ronds placés à la main : Tuvalu n'est pas sur la carte, et la plus grande île n'est pas toujours la bonne.
const RONDS = { TV: [179.2, -8.52], KI: [173, 1.4], MV: [73.5, 4.2], SC: [55.45, -4.68], FM: [158.2, 6.9], MH: [171.2, 7.1] };

// Cadres [ouest, sud, est, nord] en degrés.
const CADRES = {
  'monde': [-168, -56, 190, 80],
  'afrique': [-26, -36, 60, 38], 'amerique-nord': [-168, 6, -52, 76], 'amerique-sud': [-83, -56, -34, 13],
  'asie': [25, -11, 150, 56], 'europe': [-25, 34, 62, 71], 'oceanie': [112, -48, 189, 20],
  'afrique-nord': [-14, 8, 39, 38], 'afrique-ouest': [-26, 3, 17, 28], 'afrique-centrale': [4, -19, 32, 24],
  'afrique-est': [27, -12, 52, 19], 'afrique-australe': [10, -36, 60, 0], 'amerique-nord-centrale': [-168, 6, -52, 74],
  'caraibes': [-86, 9, -58, 28], 'moyen-orient': [25, 11, 64, 43], 'caucase-asie-centrale': [39, 34, 88, 56],
  'asie-sud': [60, -2, 98, 39], 'asie-est': [73, 17, 147, 54], 'asie-sud-est': [91, -12, 142, 29],
  'nordiques-baltes': [-25, 53, 32, 71.5], 'europe-ouest': [-11, 42, 9, 60], 'europe-sud': [-10, 34, 35, 47.5],
  'europe-centrale': [5, 45, 25, 55.5], 'balkans': [13, 34.5, 30, 48.5], 'europe-est': [20, 41, 190, 78],
};
for (const id of [...Object.keys(REGIONS), ...Object.keys(CONTINENTS)]) if (!CADRES[id]) throw new Error('Cadre manquant : ' + id);

const atlas = JSON.parse(readFileSync(resolve(process.argv[2], 'node_modules/world-atlas/countries-50m.json')));
const parNum = new Map(PAYS.filter((p) => p.num).map((p) => [p.num, p.code]));
const groupes = new Map();
for (const g of atlas.objects.countries.geometries) {
  if (g.id === '010') continue;
  const nom = g.properties.name;
  const cle = RATTACHES[nom] || parNum.get(g.id) || '_' + TERRITOIRES[nom];
  if (cle === '_undefined') throw new Error('Territoire sans nom français : ' + nom);
  groupes.set(cle, [...(groupes.get(cle) || []), g]);
}
const morceaux = new Map([...groupes].map(([cle, geos]) => {
  const g = geos.length > 1 ? merge(atlas, geos) : feature(atlas, geos[0]).geometry;
  return [cle, g.type === 'Polygon' ? [g.coordinates] : g.coordinates];
}));
// L'ONU compte la Crimée en Ukraine, Natural Earth la dessine en Russie.
const crimee = morceaux.get('RU').filter((p) => geoContains({ type: 'Polygon', coordinates: p }, [34.2, 45.2]));
if (crimee.length !== 1) throw new Error('Crimée introuvable');
morceaux.set('RU', morceaux.get('RU').filter((p) => p !== crimee[0]));
morceaux.get('UA').push(crimee[0]);
const aires = {};
const objets = {};
for (const [cle, coordinates] of morceaux) {
  const f = coordinates.length > 1 ? { type: 'MultiPolygon', coordinates } : { type: 'Polygon', coordinates: coordinates[0] };
  aires[cle] = geoArea(f) * 6371 ** 2;
  objets[cle] = geoProject(f, projection);
}

const topo = topology(objets);
for (const arc of topo.arcs) for (const p of arc) { p[0] = Math.round(p[0] * 2) / 2; p[1] = Math.round(p[1] * 2) / 2; }
const pesee = presimplify(topo);
const plan = geoPath();
const polys = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);
const airePoly = (p) => Math.abs(plan.area({ type: 'Polygon', coordinates: p }));

function trace(geometrie, aireMini) {
  let sortie = '';
  const liste = polys(geometrie).sort((a, b) => airePoly(b) - airePoly(a));
  liste.forEach((poly, i) => {
    if (i && airePoly(poly) < aireMini) return;
    for (const anneau of poly) {
      let x = Math.round(anneau[0][0]); let y = Math.round(anneau[0][1]);
      let bout = `M${x} ${y}l`; let n = 0;
      for (const p of anneau.slice(1, -1)) {
        const dx = Math.round(p[0]) - x; const dy = Math.round(p[1]) - y;
        if (!dx && !dy) continue;
        bout += (n++ && dx >= 0 ? ' ' : '') + dx + (dy >= 0 ? ' ' : '') + dy;
        x += dx; y += dy;
      }
      if (n > 1) sortie += bout + 'z';
    }
  });
  return sortie;
}
// Point le plus « au milieu » du plus grand morceau : c'est là qu'on écrit le nom.
function milieu(poly) {
  const [[x0, y0], [x1, y1]] = plan.bounds({ type: 'Polygon', coordinates: poly });
  const dedans = (x, y) => poly.reduce((r, a) => {
    for (let i = 0, j = a.length - 1; i < a.length; j = i++) {
      if ((a[i][1] > y) !== (a[j][1] > y) && x < (a[j][0] - a[i][0]) * (y - a[i][1]) / (a[j][1] - a[i][1]) + a[i][0]) r = !r;
    }
    return r;
  }, false);
  let mieux = [(x0 + x1) / 2, (y0 + y1) / 2]; let max = -1;
  for (let i = 1; i < 40; i++) for (let j = 1; j < 40; j++) {
    const x = x0 + (x1 - x0) * i / 40; const y = y0 + (y1 - y0) * j / 40;
    if (!dedans(x, y)) continue;
    let d = Infinity;
    for (const a of poly) for (const p of a) d = Math.min(d, Math.hypot((p[0] - x) / 2, p[1] - y)); // les noms sont plus larges que hauts
    if (d > max) { max = d; mieux = [x, y]; }
  }
  return { c: mieux.map(Math.round), r: Math.max(0, Math.round(max)) };
}

const fin = pesee; const gros = simplify(pesee, 140);
const formes = {};
for (const cle of groupes.keys()) {
  const g = feature(fin, fin.objects[cle]).geometry;
  const b = feature(gros, gros.objects[cle]).geometry;
  const grand = polys(g).sort((a, c) => airePoly(c) - airePoly(a))[0];
  const boite = plan.bounds(g).flat().map(Math.round);
  formes[cle] = { d: trace(g, 0), b: trace(b, 250), ...milieu(grand), ...(RONDS[cle] ? { c: point(...RONDS[cle]) } : {}), a: Math.round(Math.sqrt(airePoly(grand))), z: boite, ...(aires[cle] < 7000 || airePoly(grand) < 45 ** 2 || RONDS[cle] ? { petit: 1 } : {}) };
}
formes.TV = { d: '', b: '', r: 0, a: 0, c: point(...RONDS.TV), z: [...point(...RONDS.TV), ...point(...RONDS.TV)], petit: 1 };
for (const p of PAYS) if (!formes[p.code]) throw new Error('Absent de la carte : ' + p.fr);

const cadres = Object.fromEntries(Object.entries(CADRES).map(([id, [o, s, e, n]]) => {
  // 190° est = 170° ouest, juste avant la coupure.
  const [x0, y0] = point(o, n); const [x1, y1] = point(e, s);
  return [id, [x0, y0, id === 'oceanie' ? x1 + 250 : x1, y1]];
}));
const lignes = Object.entries(formes).map(([k, v]) => ` ${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n');
writeFileSync(new URL('donnees/carte.js', ici), `// Fabriqué par outils/fabriquer-carte.mjs, ne pas modifier à la main.
// Tracés : Natural Earth (domaine public), via world-atlas (ISC).
// d : tracé précis, b : tracé allégé, c : centre, r : place pour le nom, a : taille, z : boîte [x0,y0,x1,y1], petit : a besoin d'un rond.
// Les clés qui commencent par « _ » sont des territoires hors des 197 pays.
export const LARGEUR = ${LARGEUR};
export const CADRES = ${JSON.stringify(cadres)};
export const FORMES = {
${lignes}
};
`);
const taille = (c) => Object.values(formes).reduce((n, f) => n + f[c].length, 0);
console.log(Object.keys(formes).length, 'formes ; précis', taille('d'), 'allégé', taille('b'));
console.log('ronds :', PAYS.filter((p) => formes[p.code].petit).map((p) => p.fr).join(', '));
