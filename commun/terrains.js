// Où jouer (monde, continent, région) et petites mises en forme, pour les jeux de géographie.
import { PAYS, CONTINENTS, REGIONS } from '../donnees/pays.js';

export const pays = new Map(PAYS.map((p) => [p.code, p]));

export const TERRAINS = new Map([['monde', { nom: 'Monde entier', codes: PAYS.map((p) => p.code) }]]);
for (const [id, nom] of Object.entries(CONTINENTS)) TERRAINS.set(id, { nom, codes: PAYS.filter((p) => p.continent === id).map((p) => p.code) });
for (const [id, r] of Object.entries(REGIONS)) {
  if (!TERRAINS.has(id)) TERRAINS.set(id, { nom: r.nom, codes: PAYS.filter((p) => p.region === id).map((p) => p.code) });
}

export const score = (n, total) => `${n} / ${total}`;
export function duree(ms) {
  const s = Math.floor(ms / 1000); const h = Math.floor(s / 3600);
  const deux = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${deux(Math.floor(s / 60) % 60)}:${deux(s % 60)}` : `${Math.floor(s / 60)}:${deux(s % 60)}`;
}
