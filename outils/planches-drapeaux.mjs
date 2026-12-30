// Dessine tous les trucages et un morceau par drapeau, pour les relire à l'œil :
//   node outils/planches-drapeaux.mjs <dossier avec playwright> <dossier des images>
// Un trucage raté se note dans trucages-ecartes.txt.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const ici = new URL('..', import.meta.url);
const [, , dossier, sortie] = process.argv;
const { chromium } = createRequire(resolve(dossier, 'x.js'))('playwright');
const serveur = createServer((q, r) => {
  if (q.url === '/') { r.setHeader('content-type', 'text/html'); r.end('<!doctype html>'); return; }
  try { const f = readFileSync(new URL('.' + q.url, ici)); r.setHeader('content-type', 'text/javascript'); r.end(f); } catch { r.statusCode = 404; r.end(); }
}).listen(0);
const nav = await chromium.launch(); const page = await nav.newPage({ viewport: { width: 1500, height: 1200 } });
await page.goto(`http://localhost:${serveur.address().port}/`);
const nombre = await page.evaluate(async () => {
  const { adresse } = await import('/commun/drapeaux.js'); const { MORCEAUX, TRUCAGES } = await import('/jeux/drapeaux/questions.js');
  const trucages = Object.entries(TRUCAGES).flatMap(([c, ts]) => ts.map((t) => [`${c}/${t}`, [c, {}], [c, { trucage: t }]]));
  window.pages = []; while (trucages.length) window.pages.push(trucages.splice(0, 84));
  window.pages.push(Object.entries(MORCEAUX).map(([c, [[x, y, choix]]]) => [`${c} | ${choix.slice(0, 11)}`, [c, { vue: [x, y, 160, 120] }]]));
  document.body.style.cssText = 'margin:4px;background:#999;font:10px sans-serif';
  window.dessiner = (i) => {
    document.body.innerHTML = window.pages[i].map(([texte, ...images]) => `<div style="display:inline-block;margin:2px;width:${images.length * 100}px;height:90px;vertical-align:top">${images.map(() => '<img width=98 height=74>').join(' ')}<br>${texte}</div>`).join('');
    window.pages[i].flatMap(([, ...images]) => images).forEach(([c, o], k) => { document.images[k].src = adresse(c, o); });
  };
  return window.pages.length;
});
for (let i = 0; i < nombre; i++) {
  await page.evaluate((n) => window.dessiner(n), i);
  await page.waitForTimeout(1500); await page.screenshot({ path: resolve(sortie, `planche-${i}.png`), fullPage: true });
}
await nav.close(); serveur.close();
