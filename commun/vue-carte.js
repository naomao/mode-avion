// Dessin de la carte et gestes, pour tous les jeux de carte. Ne connaît rien aux règles.
// etat(code) : 'hors', 'terre', 'trouve', 'cible', 'revoir' (hachuré) ou 'rate' (hachuré, avec le nom).
// toucher(code) : pays touché. Avec precis : true, toucher reçoit plutôt le résultat de autour(),
// et le double toucher ne zoome plus (il compterait comme une réponse).
import { FORMES, CADRES, LARGEUR } from '../donnees/carte.js';

const ZOOM_MAX = 4;
const MARGE = 500; // un peu de mer de chaque côté, sinon les Samoa touchent le bord
const formes = Object.entries(FORMES).map(([code, f]) => ({ code, ...f, fin: new Path2D(f.d), gros: new Path2D(f.b) }));
const parCode = new Map(formes.map((f) => [f.code, f]));
const petits = formes.filter((f) => f.petit);
const parPlace = [...formes].sort((a, b) => b.r - a.r);
const [, HAUT, , BAS] = CADRES.monde;
// Le clavier de l'iPhone change un peu de hauteur pendant la saisie (barre de mots
// proposés). On dessine donc plus bas que nécessaire et on ignore ces petits écarts :
// la carte ne doit jamais bouger toute seule pendant qu'on tape.
const RESERVE = 110;
const borner = (v, a, b) => Math.min(b, Math.max(a, v));
const calme = matchMedia('(prefers-reduced-motion: reduce)');

export function creerVue(canvas, { etat, nom, toucher, precis = false }) {
  const ctx = canvas.getContext('2d');
  let l = 0; let h = 0; let dpr = 1;
  const v = { x: LARGEUR / 2, y: 10000, k: 0.02 };
  let cadre = CADRES.monde; let bouge = false;
  let couleurs = {}; let hachures = null;
  let demande = 0; let eclat = null; let trajet = null; let balise = null;

  function lireCouleurs() {
    const s = getComputedStyle(document.documentElement);
    for (const c of ['mer', 'terre', 'hors', 'cote', 'trouve', 'rate', 'rate-trait', 'cible', 'nom', 'halo']) {
      couleurs[c] = s.getPropertyValue('--' + c).trim();
    }
    const m = document.createElement('canvas'); m.width = m.height = 8;
    const c = m.getContext('2d');
    c.fillStyle = couleurs.rate; c.fillRect(0, 0, 8, 8);
    c.strokeStyle = couleurs['rate-trait']; c.lineWidth = 1.4;
    c.beginPath();
    for (const d of [-8, 0, 8]) { c.moveTo(d, 8); c.lineTo(d + 8, 0); }
    c.stroke();
    hachures = ctx.createPattern(m, 'repeat');
  }
  const kMin = () => Math.min(l / (LARGEUR + 2 * MARGE), h / (BAS - HAUT));
  function limiter() {
    v.k = borner(v.k, kMin(), ZOOM_MAX);
    const dx = l / 2 / v.k; const dy = h / 2 / v.k;
    v.x = dx * 2 >= LARGEUR + 2 * MARGE ? LARGEUR / 2 : borner(v.x, dx - MARGE, LARGEUR + MARGE - dx);
    v.y = dy * 2 >= BAS - HAUT ? (HAUT + BAS) / 2 : borner(v.y, HAUT + dy, BAS - dy);
  }
  function vueDuCadre([x0, y0, x1, y1]) {
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, k: Math.min(l / (x1 - x0), h / (y1 - y0)) };
  }
  function redessiner() { if (!demande) demande = requestAnimationFrame(dessiner); }

  const rayon = () => Math.min(8, 2.2 + v.k * 30);
  const rondVisible = (f) => f.petit && f.a * v.k < rayon() * 2.2;
  const ecran = (x, y) => [(x - v.x) * v.k + l / 2, (y - v.y) * v.k + h / 2];

  function dessiner(t) {
    demande = 0;
    if (!l || !h) return;
    if (trajet) {
      const p = borner((t - trajet.debut) / 450, 0, 1); const q = 1 - (1 - p) ** 3;
      for (const c of ['x', 'y']) v[c] = trajet.de[c] + (trajet.a[c] - trajet.de[c]) * q;
      v.k = trajet.de.k * (trajet.a.k / trajet.de.k) ** q;
      limiter();
      if (p < 1) redessiner(); else trajet = null;
    }
    const { k } = v; const e = dpr * k;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = couleurs.mer; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(e, 0, 0, e, dpr * (l / 2 - v.x * k), dpr * (h / 2 - v.y * k));
    if (hachures.setTransform) hachures.setTransform(new DOMMatrix([1 / e * dpr / 1.5, 0, 0, 1 / e * dpr / 1.5, 0, 0]));
    const bx = l / 2 / k; const by = h / 2 / k;
    const visible = (f) => f.z[2] > v.x - bx && f.z[0] < v.x + bx && f.z[3] > v.y - by && f.z[1] < v.y + by + RESERVE / k;
    const remplir = (e2) => (e2 === 'rate' || e2 === 'revoir' ? hachures : couleurs[e2]);
    ctx.lineJoin = 'round'; ctx.strokeStyle = couleurs.cote;
    ctx.lineWidth = (k < 0.05 ? 0.5 : 0.9) / k;
    for (const f of formes) {
      if (!visible(f)) continue;
      const trace = k < 0.1 ? f.gros : f.fin;
      ctx.fillStyle = remplir(etat(f.code)); ctx.fill(trace); ctx.stroke(trace);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const r = rayon();
    // Les ronds encore à trouver passent derrière les autres.
    for (const f of petits.map((p) => [p, etat(p.code)]).filter(([p, s]) => s !== 'hors' && rondVisible(p)).sort((a, b) => (b[1] === 'terre') - (a[1] === 'terre'))) {
      const [x, y] = ecran(...f[0].c);
      if (x < -r || y < -r || x > l + r || y > h + RESERVE) continue;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7);
      const manque = f[1] === 'rate' || f[1] === 'revoir';
      ctx.fillStyle = couleurs[manque ? 'rate' : f[1]]; ctx.fill();
      ctx.lineWidth = manque ? 2 : 1.2;
      ctx.strokeStyle = manque ? couleurs['rate-trait'] : couleurs.nom; ctx.stroke();
    }
    ecrireNoms(r);
    if (eclat) {
      const p = (t - eclat.debut) / 900;
      if (p >= 1) eclat = null;
      else {
        const [x, y] = ecran(...parCode.get(eclat.code).c);
        ctx.globalAlpha = calme.matches ? 1 : 1 - Math.max(0, p);
        ctx.beginPath(); ctx.arc(x, y, calme.matches ? 18 : 8 + 26 * Math.max(0, p), 0, 7);
        ctx.lineWidth = 3; ctx.strokeStyle = couleurs.trouve; ctx.stroke(); ctx.globalAlpha = 1;
        redessiner();
      }
    }
    if (balise) {
      const [x, y] = ecran(...parCode.get(balise).c);
      const p = calme.matches ? 0.4 : (t % 1300) / 1300;
      for (const [trait, couleur] of [[6, couleurs.halo], [3, couleurs.nom]]) {
        ctx.beginPath(); ctx.arc(x, y, 14 + 18 * p, 0, 7);
        ctx.lineWidth = trait; ctx.strokeStyle = couleur; ctx.stroke();
      }
      if (!calme.matches) redessiner();
    }
  }

  function ecrireNoms(r) {
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    const places = [];
    // Seulement les pays manquants, à la fin : les autres noms gênent la lecture.
    const ordre = parPlace.filter((f) => etat(f.code) === 'rate');
    for (const f of ordre) {
      const [x0, y0] = ecran(...f.c);
      if (x0 < 0 || y0 < 0 || x0 > l || y0 > h) continue;
      const texte = nom(f.code); const large = ctx.measureText(texte).width / 2;
      const x = borner(x0, large + 3, Math.max(large + 3, l - large - 3));
      const rond = rondVisible(f);
      const y = rond ? y0 + r + 9 : y0;
      if (places.some((p) => Math.abs(p.x - x) < p.large + large + 4 && Math.abs(p.y - y) < 15)) continue;
      places.push({ x, y, large });
      ctx.lineWidth = 3.5; ctx.strokeStyle = couleurs.halo; ctx.strokeText(texte, x, y);
      ctx.fillStyle = couleurs.nom; ctx.fillText(texte, x, y);
    }
  }

  function zoomer(facteur, px = l / 2, py = h / 2) {
    trajet = null; bouge = true;
    const x = v.x + (px - l / 2) / v.k; const y = v.y + (py - h / 2) / v.k;
    v.k = borner(v.k * facteur, kMin(), ZOOM_MAX);
    v.x = x - (px - l / 2) / v.k; v.y = y - (py - h / 2) / v.k;
    limiter(); redessiner();
  }
  function aller(cible) {
    trajet = null;
    if (calme.matches) { Object.assign(v, cible); limiter(); } else trajet = { de: { ...v }, a: cible, debut: performance.now() };
    redessiner();
  }

  function quelPays(px, py) {
    const proche = petits.filter((f) => rondVisible(f) && etat(f.code) !== 'hors')
      .map((f) => { const [x, y] = ecran(...f.c); return [Math.hypot(x - px, y - py), f.code]; }).sort((a, b) => a[0] - b[0])[0];
    if (proche && proche[0] < rayon() + 5) return proche[1];
    const x = v.x + (px - l / 2) / v.k; const y = v.y + (py - h / 2) / v.k;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const dessous = formes.find((f) => x >= f.z[0] && x <= f.z[2] && y >= f.z[1] && y <= f.z[3] && ctx.isPointInPath(f.fin, x, y));
    if (dessous) return dessous.code;
    return proche && proche[0] < 24 ? proche[1] : null;
  }

  // Pour les jeux où toucher est la réponse. Dit quel pays est touché, et si c'est trop
  // serré pour un doigt (serre), de combien il faut grossir pour que ce soit net.
  function autour(px, py) {
    const { k } = v; const r = rayon();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const sous = (qx, qy) => {
      const x = v.x + (qx - l / 2) / k; const y = v.y + (qy - h / 2) / k;
      return formes.find((f) => x >= f.z[0] && x <= f.z[2] && y >= f.z[1] && y <= f.z[3] && ctx.isPointInPath(f.fin, x, y));
    };
    const dessous = sous(px, py);
    const voisins = new Set([dessous]);
    for (let i = 0; i < 8; i++) voisins.add(sous(px + 9 * Math.cos(i * Math.PI / 4), py + 9 * Math.sin(i * Math.PI / 4)));
    // Un pays de quelques pixels peut passer entre ces points : on regarde aussi les centres.
    for (const f of formes) {
      if (f.a * k >= 18 || f.petit) continue;
      const [x, y] = ecran(...f.c);
      if (Math.hypot(x - px, y - py) < 12) voisins.add(f);
    }
    voisins.delete(undefined);
    for (const f of voisins) if (f.code.startsWith('_') && f !== dessous) voisins.delete(f);
    const ronds = petits.filter((f) => rondVisible(f) && etat(f.code) !== 'hors')
      .map((f) => { const [x, y] = ecran(...f.c); return { f, x, y, d: Math.hypot(x - px, y - py) }; }).sort((a, b) => a.d - b.d);
    const [proche, second] = ronds;
    const minces = [...voisins].filter((f) => f !== proche?.f && !rondVisible(f) && etat(f.code) !== 'hors' && f.a * k < 18);

    let code = dessous?.code || null;
    if (proche && (proche.d <= r + 3 || (!dessous && proche.d < 24))) code = proche.f.code;
    else if (!code && voisins.size === 1) code = [...voisins][0].code;

    let facteur = 0;
    if (second && second.d < 16) facteur = 40 / Math.max(5, Math.hypot(proche.x - second.x, proche.y - second.y));
    else if (proche && dessous && dessous !== proche.f && proche.d > r + 3 && proche.d < 16) facteur = 2.5;
    if (minces.length && (voisins.size > 1 || (proche && proche.d < 16))) facteur = Math.max(facteur, ...minces.map((f) => 34 / (f.a * k)));
    const serre = facteur > 0 && k < ZOOM_MAX * 0.9;
    return { code, dessous: dessous?.code || null, serre, facteur: borner(facteur, 2, 8), x: px, y: py };
  }

  // Un doigt déplace, deux doigts zooment.
  const doigts = new Map(); let depart = null; let dernierTap = 0;
  const lieu = (e) => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  // Empêche de perdre le clavier quand on touche la carte.
  for (const type of ['touchstart', 'mousedown']) canvas.addEventListener(type, (e) => e.preventDefault(), { passive: false });
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    doigts.set(e.pointerId, lieu(e));
    depart = doigts.size === 1 ? lieu(e) : null;
  });
  canvas.addEventListener('pointermove', (e) => {
    const avant = doigts.get(e.pointerId);
    if (!avant) return;
    const ici = lieu(e);
    if (depart) {
      if (Math.hypot(ici[0] - depart[0], ici[1] - depart[1]) < 7) return;
      depart = null;
    }
    trajet = null; bouge = true;
    if (doigts.size === 1) {
      v.x -= (ici[0] - avant[0]) / v.k; v.y -= (ici[1] - avant[1]) / v.k;
      doigts.set(e.pointerId, ici);
      limiter(); redessiner();
    } else if (doigts.size === 2) {
      const autre = [...doigts].find(([id]) => id !== e.pointerId)[1];
      const milieu = (a) => [(a[0] + autre[0]) / 2, (a[1] + autre[1]) / 2];
      const ecart = (a) => Math.max(20, Math.hypot(a[0] - autre[0], a[1] - autre[1]));
      const m0 = milieu(avant); const m1 = milieu(ici);
      v.x -= (m1[0] - m0[0]) / v.k; v.y -= (m1[1] - m0[1]) / v.k;
      doigts.set(e.pointerId, ici);
      zoomer(ecart(ici) / ecart(avant), ...m1);
    }
  });
  const lever = (e) => {
    if (!doigts.delete(e.pointerId)) return;
    if (!depart || e.type === 'pointercancel') return;
    const p = depart; depart = null;
    if (precis) { toucher(autour(...p)); return; }
    if (e.timeStamp - dernierTap < 300) { dernierTap = 0; zoomer(2, ...p); return; }
    dernierTap = e.timeStamp;
    toucher(quelPays(...p));
  };
  canvas.addEventListener('pointerup', lever);
  canvas.addEventListener('pointercancel', lever);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoomer(Math.exp(-borner(e.deltaY, -60, 60) * (e.ctrlKey ? 0.012 : 0.004)), ...lieu(e));
  }, { passive: false });

  function mesurer(exact) {
    const nl = canvas.parentElement.clientWidth; const nh = canvas.parentElement.clientHeight;
    if (!nl || !nh || (nl === l && (nh === h || (!exact && Math.abs(nh - h) <= RESERVE)))) return;
    l = nl; h = nh; dpr = Math.min(2, devicePixelRatio || 1);
    canvas.style.height = `${h + RESERVE}px`;
    canvas.width = Math.round(l * dpr); canvas.height = Math.round((h + RESERVE) * dpr);
    trajet = null;
    if (!bouge) Object.assign(v, vueDuCadre(cadre));
    limiter();
    cancelAnimationFrame(demande); demande = 0; dessiner(performance.now());
  }
  new ResizeObserver(() => mesurer(false)).observe(canvas.parentElement);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { lireCouleurs(); redessiner(); });
  lireCouleurs();

  return {
    redessiner,
    zoomer,
    cadrer(nouveau, anime = true) {
      mesurer(true);
      cadre = nouveau; bouge = false;
      if (!l || !h) return;
      if (anime) aller(vueDuCadre(cadre)); else { trajet = null; eclat = null; Object.assign(v, vueDuCadre(cadre)); limiter(); redessiner(); }
    },
    recadrer() { this.cadrer(cadre); },
    // Petit cercle à l'endroit trouvé. La carte, elle, reste où elle est.
    signaler(code) {
      eclat = { code, debut: performance.now() };
      redessiner();
    },
    // Cercle qui reste tant qu'on n'appelle pas baliser(null).
    baliser(code) { balise = code; redessiner(); },
    distance(code, x, y) { const [a, b] = ecran(...parCode.get(code).c); return Math.hypot(a - x, b - y); },
    visible(code) { const [x, y] = ecran(...parCode.get(code).c); return x > 12 && y > 12 && x < l - 12 && y < h - 12; },
    grossir({ x, y, facteur }) {
      bouge = true;
      aller({ x: v.x + (x - l / 2) / v.k, y: v.y + (y - h / 2) / v.k, k: borner(v.k * facteur, kMin(), ZOOM_MAX) });
    },
    montrer(code) {
      const f = parCode.get(code); bouge = true;
      const k = borner(Math.min(l, h) / (Math.max(f.a, 60) * 3.5), 0.04, 1.2);
      aller({ x: f.c[0], y: f.c[1], k });
      eclat = { code, debut: performance.now() + 450 };
    },
  };
}

export function cadreAutour(codes) {
  const pts = codes.map((c) => FORMES[c]);
  const x = pts.flatMap((f) => [f.c[0] - f.a / 2, f.c[0] + f.a / 2]); const y = pts.flatMap((f) => [f.c[1] - f.a / 2, f.c[1] + f.a / 2]);
  const marge = 500;
  return [Math.max(0, Math.min(...x) - marge), Math.max(HAUT, Math.min(...y) - marge), Math.min(LARGEUR, Math.max(...x) + marge), Math.min(BAS, Math.max(...y) + marge)];
}
