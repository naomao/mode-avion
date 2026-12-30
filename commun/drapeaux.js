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

// vue : [x, y, largeur, hauteur] dans un drapeau de 640 sur 480. Le morceau reste net, même en très gros plan.
export function adresse(code, { vue = null, trucage = '', etire = false } = {}) {
  let svg = DRAPEAUX[code];
  if (trucage) svg = truquer(svg, trucage);
  if (vue) svg = svg.replace(/viewBox="[^"]*"/, `viewBox="${vue.map((v) => Math.round(v * 100) / 100).join(' ')}"`);
  if (etire) svg = svg.replace('<svg ', '<svg preserveAspectRatio="none" ');
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
