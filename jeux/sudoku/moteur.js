// Fabrique des grilles de sudoku et mesure leur difficulté. Aucun affichage ici.
//
// Une « forme » décrit les règles : des groupes de cases où chaque chiffre va une seule fois.
// Pour une variante de ce genre (diagonales, blocs irréguliers…), il suffit d'une autre forme.
const TOUS = 0b111111111;
const bits = Array.from({ length: 512 }, (_, m) => { let n = 0; for (let x = m; x; x &= x - 1) n++; return n; });
const chiffre = (masque) => 32 - Math.clz32(masque); // masque d'un seul chiffre → 1 à 9
const chiffres = (masque) => { const l = []; for (let x = masque; x; x &= x - 1) l.push(x & -x); return l; };

function forme(blocDe, autres = []) {
  const neuf = [...Array(9).keys()];
  const lignes = neuf.map((l) => neuf.map((c) => l * 9 + c));
  const colonnes = neuf.map((c) => neuf.map((l) => l * 9 + c));
  const blocs = neuf.map((b) => [...Array(81).keys()].filter((i) => blocDe(Math.floor(i / 9), i % 9) === b));
  const groupes = [...lignes, ...colonnes, ...blocs, ...autres];
  const ensembles = groupes.map((g) => new Set(g));
  const voisines = Array.from({ length: 81 }, (_, i) => [...new Set(groupes.filter((g) => g.includes(i)).flat())].filter((j) => j !== i));
  // Groupes qui partagent au moins deux cases : un chiffre coincé dans la partie commune sort du reste.
  const croisements = [];
  groupes.forEach((a, i) => groupes.forEach((b, j) => {
    if (i !== j && a.filter((c) => ensembles[j].has(c)).length > 1) croisements.push([a, ensembles[j], b.filter((c) => !ensembles[i].has(c))]);
  }));
  return { lignes, colonnes, blocs, groupes, voisines, estVoisine: voisines.map((v) => new Set(v)), croisements };
}

export const FORMES = {
  classique: forme((l, c) => Math.floor(l / 3) * 3 + Math.floor(c / 3)),
};

export function melanger(liste) {
  const m = [...liste];
  for (let i = m.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [m[i], m[j]] = [m[j], m[i]]; }
  return m;
}

/* ---------- Solutions ---------- */

// Candidats de départ, ou null si la grille se contredit.
function candidats(f, grille) {
  const cand = new Uint16Array(81).fill(TOUS);
  for (let i = 0; i < 81; i++) if (grille[i] && !fixer(f, cand, i, 1 << (grille[i] - 1))) return null;
  return cand;
}
// Pose un chiffre et ses conséquences immédiates (cases qui n'ont plus qu'un choix).
function fixer(f, cand, i, m) {
  if (!(cand[i] & m)) return false;
  cand[i] = m;
  const pile = [i];
  while (pile.length) {
    const c = pile.pop();
    for (const v of f.voisines[c]) {
      if (!(cand[v] & cand[c])) continue;
      cand[v] &= ~cand[c];
      if (!cand[v]) return false;
      if (bits[cand[v]] === 1) pile.push(v);
    }
  }
  return true;
}

// Trouve jusqu'à « max » solutions. En chercher deux suffit pour savoir si la grille est unique.
export function solutions(f, grille, max = 2) {
  const trouvees = [];
  const explorer = (cand) => {
    let choix = -1; let mini = 10;
    for (let i = 0; i < 81 && mini > 2; i++) { const n = bits[cand[i]]; if (n > 1 && n < mini) { mini = n; choix = i; } }
    if (choix < 0) { trouvees.push(Array.from(cand, chiffre)); return; }
    for (const m of melanger(chiffres(cand[choix]))) {
      const suite = cand.slice();
      if (fixer(f, suite, choix, m)) explorer(suite);
      if (trouvees.length >= max) return;
    }
  };
  const depart = candidats(f, grille);
  if (depart) explorer(depart);
  return trouvees;
}

/* ---------- Difficulté : résoudre comme une personne ---------- */

function* combinaisons(liste, n, debut = 0) {
  if (!n) { yield []; return; }
  for (let i = debut; i <= liste.length - n; i++) for (const r of combinaisons(liste, n - 1, i + 1)) yield [liste[i], ...r];
}

// Rend le niveau de la technique la plus dure nécessaire :
// 0 : regarder les blocs ; 1 : lignes, colonnes et cases à un seul choix ; 2 : paires, triplets, chiffres coincés ;
// 3 : X-wing, XY-wing, coloriage… ; null : il faudrait deviner (ou aller encore plus loin).
export function difficulte(f, grille, max = 3) {
  const v = [...grille]; const cand = new Uint16Array(81).fill(TOUS); let reste = 81; let niveau = 0;
  const poser = (i, m) => { v[i] = chiffre(m); cand[i] = 0; reste--; for (const j of f.voisines[i]) cand[j] &= ~m; };
  grille.forEach((n, i) => { if (n) poser(i, 1 << (n - 1)); });
  const retirer = (cases, m) => { let change = false; for (const i of cases) if (cand[i] & m) { cand[i] &= ~m; change = true; } return change; };

  const seulDans = (groupes) => {
    for (const g of groupes) {
      let une = 0; let plus = 0;
      for (const i of g) { plus |= une & cand[i]; une |= cand[i]; }
      const m = une & ~plus;
      if (m) { const d = m & -m; poser(g.find((i) => cand[i] & d), d); return true; }
    }
    return false;
  };
  const seulChoix = () => { const i = cand.findIndex((m) => bits[m] === 1); if (i < 0) return false; poser(i, cand[i]); return true; };
  const coinces = () => f.croisements.some(([a, dansB, resteB]) => {
    let dehors = 0; let dedans = 0;
    for (const i of a) if (dansB.has(i)) dedans |= cand[i]; else dehors |= cand[i];
    return (dedans & ~dehors) && retirer(resteB, dedans & ~dehors);
  });
  const nus = (n) => f.groupes.some((g) => {
    const vides = g.filter((i) => cand[i] && bits[cand[i]] <= n);
    for (const k of combinaisons(vides, n)) {
      const m = k.reduce((s, i) => s | cand[i], 0);
      if (bits[m] === n && retirer(g.filter((i) => !k.includes(i)), m)) return true;
    }
    return false;
  });
  const caches = (n) => f.groupes.some((g) => {
    const places = chiffres(TOUS).map((d) => [d, g.filter((i) => cand[i] & d)]).filter(([, l]) => l.length && l.length <= n);
    for (const k of combinaisons(places, n)) {
      const cases = new Set(k.flatMap(([, l]) => l)); const m = k.reduce((s, [d]) => s | d, 0);
      if (cases.size === n && retirer(cases, TOUS & ~m)) return true;
    }
    return false;
  });
  // X-wing (n = 2) et swordfish (n = 3)
  const poisson = (n) => [[f.lignes, f.colonnes], [f.colonnes, f.lignes]].some(([base, travers]) => chiffres(TOUS).some((d) => {
    const utiles = base.map((g) => [g, g.map((i, p) => (cand[i] & d ? p : -1)).filter((p) => p >= 0)]).filter(([, l]) => l.length > 1 && l.length <= n);
    for (const k of combinaisons(utiles, n)) {
      const rangs = new Set(k.flatMap(([, l]) => l)); const dans = new Set(k.flatMap(([g]) => g));
      if (rangs.size === n && retirer([...rangs].flatMap((p) => travers[p]).filter((i) => !dans.has(i)), d)) return true;
    }
    return false;
  }));
  // XY-wing et XYZ-wing : un pivot et deux pinces à deux choix
  const ailes = () => cand.some((p, i) => {
    if (bits[p] !== 2 && bits[p] !== 3) return false;
    const pinces = f.voisines[i].filter((j) => bits[cand[j]] === 2 && (cand[j] & p));
    for (const [a, b] of combinaisons(pinces, 2)) {
      const commun = cand[a] & cand[b]; const tout = p | cand[a] | cand[b];
      if (bits[commun] !== 1 || bits[tout] !== 3 || cand[a] === cand[b] || (bits[p] === 2 ? (p & commun) : p !== tout)) continue;
      if (retirer(f.voisines[a].filter((j) => j !== i && f.estVoisine[b].has(j) && (bits[p] === 2 || f.estVoisine[i].has(j))), commun)) return true;
    }
    return false;
  });
  // Coloriage : un chiffre qui n'a que deux places dans un groupe est dans l'une ou dans l'autre.
  const coloriage = () => chiffres(TOUS).some((d) => {
    const liens = new Map();
    for (const g of f.groupes) {
      const l = g.filter((i) => cand[i] & d); if (l.length !== 2) continue;
      for (const [a, b] of [l, [l[1], l[0]]]) liens.set(a, [...(liens.get(a) || []), b]);
    }
    const vues = new Set();
    for (const depart of liens.keys()) {
      if (vues.has(depart)) continue;
      const couleur = new Map([[depart, 0]]); const pile = [depart];
      while (pile.length) { const a = pile.pop(); vues.add(a); for (const b of liens.get(a)) if (!couleur.has(b)) { couleur.set(b, 1 - couleur.get(a)); pile.push(b); } }
      const camps = [0, 1].map((k) => [...couleur].filter(([, x]) => x === k).map(([i]) => i));
      for (const camp of camps) if (camp.some((a) => camp.some((b) => f.estVoisine[a].has(b)))) return retirer(camp, d);
      const cibles = [...cand.keys()].filter((i) => (cand[i] & d) && !couleur.has(i) && camps.every((camp) => camp.some((a) => f.estVoisine[a].has(i))));
      if (retirer(cibles, d)) return true;
    }
    return false;
  });

  const etapes = [
    [() => seulDans(f.blocs)],
    [() => seulDans(f.groupes), seulChoix],
    [coinces, () => nus(2), () => caches(2), () => nus(3)],
    [() => caches(3), () => nus(4), () => poisson(2), ailes, coloriage, () => poisson(3)],
  ];
  while (reste) {
    let trouve = false;
    for (let n = 0; n <= max && !trouve; n++) if (etapes[n].some((t) => t())) { trouve = true; niveau = Math.max(niveau, n); }
    if (!trouve) return null;
  }
  return niveau;
}

/* ---------- Fabriquer ---------- */

// indices : nombre de chiffres donnés sous lequel on ne descend pas. Les grilles dures sont creusées au maximum.
export const NIVEAUX = {
  facile: { nom: 'Facile', rang: 0, indices: 40 },
  moyen: { nom: 'Moyen', rang: 1, indices: 32 },
  difficile: { nom: 'Difficile', rang: 2, indices: 0 },
  expert: { nom: 'Expert', rang: 3, indices: 0 },
};

// Un essai : rend une grille du niveau demandé, ou null si le hasard en a donné une autre.
export function essayer(variante, niveau) {
  const f = FORMES[variante]; const { rang, indices } = NIVEAUX[niveau];
  const [solution] = solutions(f, Array(81).fill(0), 1);
  const grille = [...solution]; let n = 81;
  // On enlève les chiffres deux par deux, en symétrie, tant que la solution reste unique.
  for (const i of melanger([...Array(41).keys()])) {
    const paire = i === 40 ? [40] : [i, 80 - i];
    if (n - paire.length < indices) continue;
    for (const c of paire) grille[c] = 0;
    // Une grille que la logique résout n'a forcément qu'une solution.
    if (rang < 2 ? difficulte(f, grille, rang) === null : solutions(f, grille).length !== 1) for (const c of paire) grille[c] = solution[c];
    else n -= paire.length;
  }
  if (difficulte(f, grille, rang) !== rang || solutions(f, grille).length !== 1) return null;
  return { donnee: grille.join(''), solution: solution.join('') };
}

// En général quelques centièmes de seconde, même pour Expert.
export function fabriquer(variante, niveau) {
  for (;;) { const g = essayer(variante, niveau); if (g) return g; }
}
