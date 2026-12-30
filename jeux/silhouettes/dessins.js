// Les dessins du jeu : un pays seul, ou à sa place parmi ses voisins.
import { FORMES } from '../../donnees/carte.js';
import { SILHOUETTES } from '../../donnees/silhouettes.js';

// angle : en degrés, pour la forme tournée.
export function silhouette(code, angle = 0) {
  const { d, l, h } = SILHOUETTES[code]; const a = angle * Math.PI / 180;
  const [c, s] = [Math.abs(Math.cos(a)), Math.abs(Math.sin(a))];
  const large = l * c + h * s; const haut = l * s + h * c;
  const vue = [(l - large) / 2 - 10, (h - haut) / 2 - 10, large + 20, haut + 20].map((v) => Math.round(v)).join(' ');
  return `<svg viewBox="${vue}" role="img" aria-label="Forme à deviner"><path class="forme" d="${d}"${angle ? ` transform="rotate(${angle} ${l / 2} ${h / 2})"` : ''}/></svg>`;
}

// ampleur : largeur montrée, en nombre de fois la taille du pays. mini : largeur minimale, pour les petits pays.
export function situation(code, ampleur, mini, texte) {
  const [x0, y0, x1, y1] = SILHOUETTES[code].z; const taille = Math.max(x1 - x0, y1 - y0);
  const cote = Math.min(9000, Math.max(taille * ampleur, mini, taille * 1.15)); const x = (x0 + x1) / 2; const y = (y0 + y1) / 2;
  // Plus large que demandé : l'image déborde quand l'écran n'est pas carré.
  const b = [x - cote * 1.6, y - cote * 1.6, x + cote * 1.6, y + cote * 1.6];
  const chemins = Object.entries(FORMES).filter(([, f]) => f.d && f.z[2] > b[0] && f.z[0] < b[2] && f.z[3] > b[1] && f.z[1] < b[3]).sort(([c]) => (c === code ? 1 : -1))
    .map(([c, f]) => `<path${c === code ? ' class="ici"' : c.startsWith('_') ? ' class="hors"' : ''} d="${cote < 4000 ? f.d : f.b}"/>`).join('');
  const rond = taille < cote * 0.08 ? `<circle cx="${x}" cy="${y}" r="${Math.round(Math.max(taille * 0.8, cote * 0.045))}"/>` : '';
  return `<svg class="situation" viewBox="${Math.round(x - cote / 2)} ${Math.round(y - cote / 2)} ${Math.round(cote)} ${Math.round(cote)}" role="img" aria-label="${texte}">${chemins}${rond}</svg>`;
}
