// Affichage des drapeaux : entier, un morceau seulement, ou truqué pour « L'intrus ».
import { DRAPEAUX } from '../donnees/drapeaux.js';

export const LARGEUR = 640; export const HAUTEUR = 480;
const lire = (svg) => new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
export const formes = (racine) => [...racine.querySelectorAll('path,use,circle,rect,ellipse,polygon')].filter((e) => !e.closest('defs,clipPath,mask,pattern'));

// Trucages : m (miroir), r (retourné), s:n (forme n enlevée), d:n (fin de la forme n enlevée), c:n:couleur (forme n recoloriée)
export function truquer(svg, trucage) {
  const [type, n, couleur] = trucage.split(':');
  const racine = lire(svg);
  if (type === 'm' || type === 'r') {
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('transform', type === 'm' ? `matrix(-1 0 0 1 ${LARGEUR} 0)` : `matrix(1 0 0 -1 0 ${HAUTEUR})`);
    g.append(...racine.childNodes); racine.append(g);
  } else {
    const forme = formes(racine)[Number(n)];
    if (type === 's') forme.remove();
    if (type === 'c') { forme.removeAttribute('style'); forme.setAttribute('fill', couleur); }
    if (type === 'd') { const d = forme.getAttribute('d'); forme.setAttribute('d', d.slice(0, Math.max(d.lastIndexOf('M'), d.lastIndexOf('m')))); }
  }
  return new XMLSerializer().serializeToString(racine);
}

// Un camembert des couleurs, sans le dessin. parts : [[couleur, pourcentage], …]
export function camembert(parts) {
  let angle = -Math.PI / 2; const [cx, cy, rayon] = [215, 240, 185]; const point = (a) => `${(cx + rayon * Math.cos(a)).toFixed(1)} ${(cy + rayon * Math.sin(a)).toFixed(1)}`;
  const pas = 60; const haut = cy - (parts.length * pas) / 2;
  const dessin = parts.map(([couleur, part], i) => {
    const debut = angle; angle += (part / 100) * 2 * Math.PI;
    return `<path fill="${couleur}" d="M${cx} ${cy}L${point(debut)}A${rayon} ${rayon} 0 ${part > 50 ? 1 : 0} 1 ${point(angle)}Z"/>`
      + `<rect x="450" y="${haut + i * pas + 8}" width="44" height="44" rx="6" fill="${couleur}"/><text x="510" y="${haut + i * pas + 41}">${Math.round(part)} %</text>`;
  }).join('');
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LARGEUR} ${HAUTEUR}" font-family="system-ui,-apple-system,sans-serif" font-size="32" font-weight="600" fill="#14181e"><rect width="${LARGEUR}" height="${HAUTEUR}" rx="16" fill="#a9afb8"/>${dessin}</svg>`)}`;
}

// vue : [x, y, largeur, hauteur] dans un drapeau de 640 sur 480. Le morceau reste net, même en très gros plan.
export function adresse(code, { vue = null, trucage = '', etire = false } = {}) {
  let svg = DRAPEAUX[code];
  if (trucage) svg = truquer(svg, trucage);
  if (vue) svg = svg.replace(/viewBox="[^"]*"/, `viewBox="${vue.map((v) => Math.round(v * 100) / 100).join(' ')}"`);
  if (etire) svg = svg.replace('<svg ', '<svg preserveAspectRatio="none" ');
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
