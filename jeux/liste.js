// Ajouter un jeu : créer son dossier, ajouter une ligne ici avec sa catégorie,
// puis ajouter ses fichiers à la liste de sw.js.
// Les catégories s'affichent dans cet ordre. Une catégorie sans jeu n'apparaît pas.
export const CATEGORIES = [
  { id: 'geographie', nom: 'Géographie' },
  { id: 'casse-tetes', nom: 'Casse-têtes' },
  { id: 'mots', nom: 'Mots' },
];

export const JEUX = [
  { id: 'carte', categorie: 'geographie', nom: 'Les pays sur la carte', texte: 'Tape les noms, la carte se remplit.', dossier: 'jeux/carte/' },
  { id: 'ou-est-ce', categorie: 'geographie', nom: 'Où est-ce ?', texte: 'Un nom, et tu touches le pays. Sans clavier.', dossier: 'jeux/ou-est-ce/' },
  { id: 'capitales', categorie: 'geographie', nom: 'Les capitales', texte: 'Apprends-les par petits groupes, puis teste-toi. À toucher ou à taper.', dossier: 'jeux/capitales/' },
  { id: 'drapeaux', categorie: 'geographie', nom: 'Les drapeaux', texte: 'Entiers, en morceaux, en gros plan, en gris, en couleurs seules, jumeaux ou truqués. À toucher ou à taper.', dossier: 'jeux/drapeaux/' },
  { id: 'silhouettes', categorie: 'geographie', nom: 'Les silhouettes', texte: 'Reconnais un pays à sa forme, seul ou parmi ses voisins, par région. À toucher ou à taper.', dossier: 'jeux/silhouettes/' },
  { id: 'perle-rare', categorie: 'geographie', nom: 'La perle rare', texte: 'Sept questions ouvertes, une réponse chacune : plus elle est rare, plus tu marques. À taper.', dossier: 'jeux/perle-rare/' },
  { id: 'sudoku', categorie: 'casse-tetes', nom: 'Le sudoku', texte: 'Quatre niveaux, avec des notes. Toujours une seule solution, sans jamais deviner.', dossier: 'jeux/sudoku/' },
  { id: 'familles', categorie: 'mots', nom: 'Les quatre familles', texte: 'Seize mots, quatre familles cachées, et des pièges. Sans clavier.', dossier: 'jeux/familles/' },
  { id: 'mot-mystere', categorie: 'mots', nom: 'Le mot mystère', texte: 'Un mot de 5 ou 6 lettres à trouver en six essais. À toucher ou à taper.', dossier: 'jeux/mot-mystere/' },
];
