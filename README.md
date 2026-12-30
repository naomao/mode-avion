# mode-avion

Mes jeux hors ligne : https://naomao.github.io/mode-avion/

- `jeux/` : un dossier par jeu, et `liste.js` pour les afficher sur l'accueil, par catégorie
- `commun/` : ce que les jeux partagent (carte, sauvegarde, chronomètre)
- `donnees/` : les 197 pays, les noms acceptés, la carte, les silhouettes et les drapeaux
- `outils/` : fabrication de la carte, des silhouettes, des questions sur les drapeaux et de « La perle rare », et des exercices de sudoku, contrôle des grilles des « Quatre familles », listes du « Mot mystère », inutile pour jouer
- `reparer/` : remet la dernière version quand la mise à jour ne vient pas, sans toucher aux records
- À chaque mise en ligne : changer `VERSION` dans `sw.js` et compléter `FICHIERS`

## Sources

- Carte : [Natural Earth](https://www.naturalearthdata.com/) (domaine public), via world-atlas (ISC)
- Pays : d'après [world-countries](https://github.com/mledoze/countries), licence ODbL, relus et complétés
- Drapeaux : d'après [flag-icons](https://github.com/lipis/flag-icons), licence MIT (`donnees/licence-drapeaux.txt`), allégés. Les faux drapeaux du jeu « L'intrus » sont fabriqués exprès.
- Mots du « Mot mystère » : d'après [Lexique 3](http://www.lexique.org) (Boris New et Christophe Pallier), licence [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.fr), triés et réduits ; `jeux/mot-mystere/mots.js` est sous la même licence. Mots acceptés complétés avec [an-array-of-french-words](https://github.com/words/an-array-of-french-words) (MIT)
