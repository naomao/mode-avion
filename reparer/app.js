// Remet l'appli à la dernière version quand la mise à jour ne vient pas : /mode-avion/reparer/
// Remplace seulement les copies des fichiers. Les records (localStorage) ne sont jamais touchés.
// Ce fichier doit s'appeler app.js : les versions 0.5.0 et plus anciennes affichent leur accueil
// à cette adresse, et c'est lui qui le charge. D'où aussi le style en direct, sans feuille de style.
const accueil = new URL('../', location.href.replace(/[^/]*$/, '')).href;
const dire = (texte, conseil = '') => {
  document.body.style.cssText = 'font: 18px/1.5 system-ui, sans-serif; max-width: 34rem; margin: 0 auto; padding: 3rem 1.25rem;';
  const titre = document.createElement('h1'); titre.textContent = 'Mode avion';
  const etat = document.createElement('p'); etat.id = 'etat'; etat.setAttribute('role', 'status'); etat.style.fontWeight = '600'; etat.textContent = texte;
  const suite = document.createElement('p'); suite.id = 'conseil'; suite.textContent = conseil;
  document.body.replaceChildren(titre, etat, suite);
};

// Installe la dernière version et l'active tout de suite, même si d'autres onglets sont ouverts.
// L'ancienne copie n'est effacée que lorsque la nouvelle est complète.
async function installer() {
  const reg = await navigator.serviceWorker.register(`${accueil}sw.js`, { scope: accueil, updateViaCache: 'none' });
  if (!reg.installing && !reg.waiting) await reg.update();
  const sw = reg.installing || reg.waiting;
  if (!sw) return Boolean(reg.active);
  return new Promise((fini) => {
    const delai = setTimeout(() => fini(false), 90000);
    const suivre = () => {
      if (sw.state === 'installed') sw.postMessage({ type: 'INSTALLER' });
      if (sw.state === 'activated' || sw.state === 'redundant') { clearTimeout(delai); fini(sw.state === 'activated'); }
    };
    sw.addEventListener('statechange', suivre); suivre();
  });
}

async function reparer() {
  dire('Réparation en cours…', 'Tes records ne sont pas touchés.');
  // D'abord vérifier que le site répond : sinon, on garde la copie actuelle, qui marche hors ligne.
  let version; let texte;
  try {
    const arret = new AbortController(); const delai = setTimeout(() => arret.abort(), 20000);
    const reponse = await fetch(`${accueil}sw.js`, { cache: 'reload', signal: arret.signal });
    texte = reponse.ok ? await reponse.text() : '';
    version = texte.match(/VERSION = '([^']+)'/)?.[1];
    clearTimeout(delai);
  } catch { version = null; }
  if (!version) {
    dire('Le site ne répond pas.', 'Rien n\'a été changé. Vérifie ta connexion, essaie un autre réseau si tu peux, puis recharge cette page.');
    return;
  }
  dire(`Installation de la version ${version}…`, 'Garde cette page ouverte. Tes records ne sont pas touchés.');
  if (!await installer()) {
    // Installation bloquée : on repart de zéro, après avoir retéléchargé chaque fichier.
    const fichiers = JSON.parse(texte.match(/const FICHIERS = (\[[\s\S]*?\]);/)[1].replace(/'/g, '"').replace(/,\s*\]/, ']'));
    for (const f of fichiers) if (!(await fetch(accueil + f, { cache: 'reload' })).ok) throw new Error(f);
    for (const reg of await navigator.serviceWorker.getRegistrations()) if (reg.scope === accueil) await reg.unregister();
    for (const nom of await caches.keys()) if (nom.startsWith('mode-avion-')) await caches.delete(nom);
  }
  location.replace(accueil);
}
reparer().catch((e) => dire('La réparation a échoué.', `Tes records sont intacts. Détail : ${e.message}`));
