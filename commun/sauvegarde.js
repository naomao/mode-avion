// Lecture et écriture dans l'appareil, communes à tous les jeux.
// Chaque jeu range ses données sous « mode-avion:<jeu> » et, pour la page
// d'accueil, un petit résumé sous « mode-avion:resume:<jeu> ».
const PREFIXE = 'mode-avion:';

export function lire(cle, defaut) {
  try {
    return JSON.parse(localStorage.getItem(PREFIXE + cle)) ?? defaut;
  } catch {
    return defaut;
  }
}

export function ecrire(cle, valeur) {
  try {
    localStorage.setItem(PREFIXE + cle, JSON.stringify(valeur));
    return true;
  } catch {
    return false;
  }
}

export function toutExporter() {
  const donnees = {};
  for (let i = 0; i < localStorage.length; i++) {
    const cle = localStorage.key(i);
    if (cle.startsWith(PREFIXE)) donnees[cle] = localStorage.getItem(cle);
  }
  return JSON.stringify({ appli: 'mode-avion', format: 1, date: new Date().toISOString(), donnees });
}

// Vérifie le fichier avant de toucher à quoi que ce soit.
export function lireExport(texte) {
  const { appli, donnees } = JSON.parse(texte);
  if (appli !== 'mode-avion' || !donnees || typeof donnees !== 'object') throw new Error('fichier inconnu');
  for (const [cle, valeur] of Object.entries(donnees)) {
    if (!cle.startsWith(PREFIXE) || typeof valeur !== 'string') throw new Error('fichier abîmé');
    JSON.parse(valeur);
  }
  return donnees;
}

export function toutImporter(donnees) {
  const anciennes = Object.keys(localStorage).filter((c) => c.startsWith(PREFIXE));
  for (const cle of anciennes) if (!(cle in donnees)) localStorage.removeItem(cle);
  for (const [cle, valeur] of Object.entries(donnees)) localStorage.setItem(cle, valeur);
}
