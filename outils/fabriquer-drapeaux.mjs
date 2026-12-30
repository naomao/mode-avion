// Fabrique donnees/drapeaux.js et jeux/drapeaux/questions.js. À relancer seulement si un drapeau change :
//   npm install --prefix <dossier> flag-icons@7 svgo playwright
//   node outils/fabriquer-drapeaux.mjs <dossier>
// Compter deux minutes. Ensuite, relire les dessins avec outils/planches-drapeaux.mjs. L'appli n'utilise aucun de ces paquets.
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const ici = new URL('..', import.meta.url);
const dossier = process.argv[2];
const requis = createRequire(resolve(dossier, 'x.js'));
const { optimize } = requis('svgo');
const { chromium } = requis('playwright');
const { PAYS } = await import('data:text/javascript,' + encodeURIComponent(readFileSync(new URL('donnees/pays.js', ici), 'utf8')));
const CODES = PAYS.map((p) => p.code);

// Trucages écartés après relecture à l'œil (invisibles, ou qui abîment le dessin).
const ECARTES = new Set(readFileSync(new URL('trucages-ecartes.txt', import.meta.url), 'utf8').split(/\s+/).filter(Boolean));

const originaux = {}; const drapeaux = {};
for (const c of CODES) {
  originaux[c] = readFileSync(resolve(dossier, 'node_modules/flag-icons/flags/4x3', `${c.toLowerCase()}.svg`), 'utf8');
  drapeaux[c] = optimize(originaux[c], { floatPrecision: 2, plugins: [{ name: 'preset-default', params: { overrides: { mergePaths: false } } }] }).data;
  if (!/viewBox="0 0 640 480"/.test(drapeaux[c])) throw new Error(`viewBox : ${c}`);
}
writeFileSync(new URL('donnees/drapeaux.js', ici), `// Les 197 drapeaux (format 4:3). Fabriqué par outils/fabriquer-drapeaux.mjs : ne pas modifier à la main.
// D'après flag-icons, licence MIT, Copyright (c) 2013 Panayiotis Lipiridis. Texte de la licence : donnees/licence-drapeaux.txt
export const DRAPEAUX = {
${CODES.map((c) => `  ${c}: ${JSON.stringify(drapeaux[c])},`).join('\n')}
};
`);

const TYPES = { js: 'text/javascript', html: 'text/html' };
const serveur = createServer((q, r) => {
  if (q.url === '/') { r.setHeader('content-type', TYPES.html); r.end('<!doctype html>'); return; }
  try { const f = readFileSync(new URL('.' + q.url, ici)); r.setHeader('content-type', TYPES.js); r.end(f); } catch { r.statusCode = 404; r.end(); }
}).listen(0);
const nav = await chromium.launch(); const page = await nav.newPage({ viewport: { width: 1500, height: 1000 } });
page.on('console', (m) => console.log(m.text()));
await page.goto(`http://localhost:${serveur.address().port}/`);

const resultat = await page.evaluate(async ({ codes, originaux, ecartes }) => {
  const { DRAPEAUX } = await import('/donnees/drapeaux.js');
  const { truquer, formes } = await import('/commun/drapeaux.js');
  const refuses = new Set(ecartes);
  async function pixels(svg, w, h) {
    const img = new Image(); img.src = `data:image/svg+xml,${encodeURIComponent(svg.replace('<svg ', '<svg width="640" height="480" '))}`; await img.decode();
    const c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
    c.imageSmoothingQuality = 'high'; c.drawImage(img, 0, 0, w, h);
    return c.getImageData(0, 0, w, h).data;
  }
  const lineaire = (v) => { v /= 255; return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92; };
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  function lab(r, g, b) {
    r = lineaire(r); g = lineaire(g); b = lineaire(b);
    const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047); const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b); const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  }

  // La version allégée doit rester identique à l'original.
  for (const c of codes) {
    const a = await pixels(originaux[c], 320, 240); const b = await pixels(DRAPEAUX[c], 320, 240); let n = 0;
    for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60) n++;
    if (n > 40) console.log(`allégé différent : ${c} ${n}`);
  }

  /* Morceaux : un quart de la largeur et de la hauteur, comparé à toutes les fenêtres de tous les autres drapeaux. */
  const W = 96; const H = 72; const FW = 24; const FH = 18; const PAS = 3;
  const labs = {}; const gris = {}; const fenetres = {};
  for (const c of codes) {
    const p = await pixels(DRAPEAUX[c], W, H); const l = new Float32Array(W * H * 3); const alpha = new Uint8Array(W * H); const g = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) { const [r, v, b, a] = p.subarray(i * 4, i * 4 + 4); l.set(lab(r, v, b), i * 3); alpha[i] = a; g[i] = (0.2126 * r + 0.7152 * v + 0.0722 * b) / 2.55; }
    labs[c] = l; gris[c] = g; const liste = [];
    for (let y = 0; y + FH <= H; y += PAS) for (let x = 0; x + FW <= W; x += PAS) {
      const v = new Float32Array(144); let opaque = true;
      for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) {
        const k = (y + j) * W + x + i; if (alpha[k] < 250) opaque = false;
        const t = (Math.floor(j / 3) * 8 + Math.floor(i / 3)) * 3;
        for (let q = 0; q < 3; q++) v[t + q] += l[k * 3 + q] / 9;
      }
      if (!opaque) continue;
      // Part de la couleur la plus présente : trop uni, c'est impossible à deviner.
      let uni = 0;
      for (let a = 0; a < 144; a += 3) { let n = 0; for (let b = 0; b < 144; b += 3) if (Math.hypot(v[a] - v[b], v[a + 1] - v[b + 1], v[a + 2] - v[b + 2]) < 12) n++; uni = Math.max(uni, n / 48); }
      liste.push({ x, y, v, uni });
    }
    fenetres[c] = liste;
  }
  const ecart = (a, b, max) => { let s = 0; for (let i = 0; i < 144; i += 3) { s += Math.sqrt((a[i] - b[i]) ** 2 + (a[i + 1] - b[i + 1]) ** 2 + (a[i + 2] - b[i + 2]) ** 2); if (s > max * 48) return max; } return s / 48; };
  let graine = 7; const hasard = () => { graine = (graine * 16807) % 2147483647; return graine / 2147483647; };
  const morceaux = {}; const sansCouleurs = {};
  for (const c of codes) {
    const possibles = fenetres[c].filter((w) => w.uni < 0.86).sort(() => hasard() - 0.5); const pris = [];
    for (const w of possibles) {
      if (pris.length >= 6) break;
      if (pris.some((p) => Math.abs(p.x - w.x) < 14 && Math.abs(p.y - w.y) < 11)) continue;
      const proches = codes.filter((d) => d !== c).map((d) => { let m = 60; for (const o of fenetres[d]) m = Math.min(m, ecart(w.v, o.v, m)); return [d, m]; }).sort((a, b) => a[1] - b[1]);
      pris.push({ x: w.x, y: w.y, choix: proches.filter(([, m]) => m >= 14).slice(0, 7).map(([d]) => d).join(' '), aussi: proches.filter(([, m]) => m < 14).map(([d]) => d).join(' ') });
    }
    if (!pris.length) console.log(`aucun morceau : ${c}`);
    morceaux[c] = pris.map((p) => [p.x * 640 / W, p.y * 480 / H, p.choix, p.aussi]);
    const grisProches = codes.filter((d) => d !== c).map((d) => { let s = 0; let n = 0; for (let i = 0; i < W * H; i++) { const e = Math.abs(gris[c][i] - gris[d][i]); s += e; if (e > 20) n++; } return [d, s / (W * H), n / (W * H)]; })
      .sort((a, b) => a[1] - b[1]);
    sansCouleurs[c] = [grisProches.filter(([, m]) => m >= 7).slice(0, 8), grisProches.filter(([, m, visible]) => m < 7 && visible < 0.015)].map((l) => l.map(([d]) => d).join(' '));
  }

  /* Couleurs seules : la part de chaque couleur, les teintes presque pareilles regroupées.
     Dessin en grand, pour que les bords flous pèsent moins de 1 %. */
  const parts = {}; const palettes = {};
  const loin = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  for (const c of codes) {
    const p = await pixels(DRAPEAUX[c], 960, 720); const compte = new Map(); let total = 0;
    for (let i = 0; i < p.length; i += 4) if (p[i + 3] > 250) { const k = (p[i] << 16) | (p[i + 1] << 8) | p[i + 2]; compte.set(k, (compte.get(k) || 0) + 1); total++; }
    const groupes = [];
    for (const [k, n] of [...compte].sort((a, b) => b[1] - a[1])) {
      const l = lab(k >> 16, (k >> 8) & 255, k & 255); let g = null; let m = Infinity;
      for (const x of groupes) { const d = loin(x.lab, l); if (d < m) { m = d; g = x; } }
      // Les pixels de bord, mélange de deux couleurs, rejoignent la plus proche.
      if (g && (m < 20 || n < total * 0.004)) g.n += n; else groupes.push({ couleur: `#${k.toString(16).padStart(6, '0')}`, lab: l, n });
    }
    const gardes = groupes.filter((g) => g.n >= total * 0.01).sort((a, b) => b.n - a.n).slice(0, 7); const somme = gardes.reduce((s, g) => s + g.n, 0);
    palettes[c] = gardes.map((g) => ({ lab: g.lab, part: g.n / somme }));
    parts[c] = gardes.map((g) => [g.couleur, Math.round((g.n / somme) * 1000) / 10]);
  }
  // Coût pour changer une palette en l'autre : on associe d'abord les couleurs les plus proches.
  const cout = (a, b) => {
    const x = a.map((g) => g.part); const y = b.map((g) => g.part); let s = 0;
    const paires = a.flatMap((g, i) => b.map((h, j) => [loin(g.lab, h.lab), i, j])).sort((p, q) => p[0] - q[0]);
    for (const [d, i, j] of paires) { const m = Math.min(x[i], y[j]); x[i] -= m; y[j] -= m; s += m * Math.min(d, 80); }
    return s;
  };
  const couleurs = {};
  for (const c of codes) {
    const proches = codes.filter((d) => d !== c).map((d) => [d, cout(palettes[c], palettes[d])]).sort((a, b) => a[1] - b[1]);
    couleurs[c] = [parts[c], proches.filter(([, m]) => m >= 9).slice(0, 8), proches.filter(([, m]) => m < 9)].map((l, i) => (i ? l.map(([d]) => d).join(' ') : l));
  }

  /* Trucages : on essaie tout, on garde ce qui se voit sans sauter aux yeux. */
  const intrus = {};
  for (const c of codes) {
    // On ne truque pas les drapeaux qui portent un texte ou un symbole religieux.
    if (['SA', 'IQ', 'IR', 'AF', 'IL', 'VA'].includes(c)) { intrus[c] = []; continue; }
    const svg = DRAPEAUX[c]; const vrai = await pixels(svg, 160, 120);
    const racine = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement; const f = formes(racine);
    const couleurs = [...new Set([...svg.matchAll(/fill="(#[0-9a-f]{3,6}|red)"/g)].map((m) => m[1]))].slice(0, 5); if (!couleurs.includes('#fff')) couleurs.push('#fff');
    const change = async (t) => { let s; try { s = truquer(svg, t); } catch { return 0; } const p = await pixels(s, 160, 120).catch(() => vrai); let n = 0; for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - vrai[i]) + Math.abs(p[i + 1] - vrai[i + 1]) + Math.abs(p[i + 2] - vrai[i + 2]) + Math.abs(p[i + 3] - vrai[i + 3]) > 110) n++; return n / 19200; };
    const retenir = async (liste, min, max, combien) => { const bons = []; for (const t of liste) { if (bons.length >= combien) break; const p = await change(t); if (p >= min && p <= max) bons.push(t); } return bons; };
    const rangs = f.map((_, i) => i).sort(() => hasard() - 0.5).slice(0, 120);
    const chemins = rangs.filter((i) => /m[^m]+m/i.test(f[i].getAttribute('d') || ''));
    const garde = [
      ...await retenir(chemins.map((i) => `d:${i}`), 0.004, 0.06, 1),
      ...await retenir(rangs.map((i) => `s:${i}`), 0.006, 0.07, 1),
      ...await retenir(rangs.flatMap((i) => couleurs.map((k) => `c:${i}:${k}`)).sort(() => hasard() - 0.5), 0.008, 0.09, 1),
    ];
    garde.push(...await retenir(['m', 'r'].sort(() => hasard() - 0.5), 0.02, 1, garde.length > 1 ? 1 : 2));
    intrus[c] = garde.filter((t) => !refuses.has(`${c}/${t}`));
  }
  return { morceaux, sansCouleurs, couleurs, intrus };
}, { codes: CODES, originaux, ecartes: [...ECARTES] });

writeFileSync(new URL('jeux/drapeaux/questions.js', ici), `// Fabriqué par outils/fabriquer-drapeaux.mjs : ne pas modifier à la main.
// MORCEAUX : coin gauche, coin haut (drapeau de 640 sur 480), puis les mauvaises réponses possibles, de la plus à la moins ressemblante.
// Enfin, les drapeaux qui ont presque le même morceau : jamais proposés comme choix, mais acceptés quand on tape le nom.
export const MORCEAUX = {
${CODES.map((c) => `  ${c}: ${JSON.stringify(resultat.morceaux[c])},`).join('\n')}
};
// Drapeau en gris : mauvaises réponses possibles, puis drapeaux presque pareils (acceptés quand on tape le nom).
export const GRIS = {
${CODES.map((c) => `  ${c}: ${JSON.stringify(resultat.sansCouleurs[c])},`).join('\n')}
};
// Part de chaque couleur en %, puis mauvaises réponses possibles et drapeaux aux proportions presque pareilles, comme pour GRIS.
export const COULEURS = {
${CODES.map((c) => `  ${c}: ${JSON.stringify(resultat.couleurs[c])},`).join('\n')}
};
// Trucages pour « L'intrus », voir commun/drapeaux.js.
export const TRUCAGES = {
${CODES.filter((c) => resultat.intrus[c].length).map((c) => `  ${c}: ${JSON.stringify(resultat.intrus[c])},`).join('\n')}
};
`);

await nav.close(); serveur.close();
