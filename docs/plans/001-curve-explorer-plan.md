---
spec: docs/specs/001-curve-explorer.md
date: 2026-12-16
---

# Plan : Traceur de courbes à paramètre variable

## Reprise
Prochaine tâche : aucune. Plan terminé ; npm test vert (28 tests), vérification manuelle faite (CDN réel, aucune erreur console).

## Compléments à la spec
Décisions prises ici parce que la spec ne les fixe pas. `to-code-simple` les
reporte dans la section « Écarts à l'implémentation » de la spec quand elles
sont appliquées.
- Tests :
  - les fichiers vont dans `tests/`, sont lancés par `npm test`
    (`node --test tests/`) et partagent un helper `tests/helpers.mjs` ;
  - `index.html` est chargé en `file://` et le CDN est intercepté par
    `page.route` : c'est le mode d'usage réel ;
  - versions : Playwright `1.66.0` et `plotly.js-dist-min@3.0.1`, pour avoir
    la même version que le CDN.
- Le cœur logique est un bloc `<script>` qui ne dépend pas de Plotly et qui
  s'exécute avant l'UI : les tests du cœur passent même si le CDN échoue.
- Le seuil de coupure aux asymptotes est fixé ainsi : on coupe si deux points
  consécutifs changent de signe et si `|Δy|` dépasse la hauteur de la
  fenêtre y. C'est la règle la plus simple qui coupe `tan` et `1/x` sans couper
  `x**3`.
- Le throttle de l'URL est de 200 ms : c'est suffisant pour un curseur et ça
  n'a pas d'effet visible.
- L'état est encodé en hash `#s=` + `encodeURIComponent(JSON)` : c'est lisible,
  et il n'y a pas besoin de compression pour un état aussi petit.
- Les exemples cliquables chargent leur équation avec les valeurs par défaut
  des paramètres : c'est ce que demande la spec, rien de plus.
- La palette des instantanés reprend les 8 couleurs catégorielles de Plotly
  (`#1f77b4`…), sans le gris de la référence : ce sont des couleurs connues,
  bien distinctes.

## Tâches
- [x] 1. Mettre en place l'outillage de test.
  Créer `package.json` (devDependencies `playwright`, `plotly.js-dist-min`,
  script `test`) et `tests/helpers.mjs` (lancement de Chromium, interception
  du CDN, ouverture de la page avec un hash optionnel). Créer un `index.html`
  minimal qui expose `window.PlotTwist = {}`, et un test de fumée.
  Fin : `npm test` vert (fumée : `window.PlotTwist` existe et Plotly est chargé).
- [x] 2. Écrire le parseur `PlotTwist.parse`.
  Grammaire, précédences, fonctions et constantes, préfixes `np.`/`math.`,
  détection des paramètres, messages d'erreur (`^`, multiplication implicite,
  fonction inconnue).
  Fin : `tests/core.test.mjs`, tests du parseur, verts.
- [x] 3. Écrire `PlotTwist.compile` et `PlotTwist.sample`.
  `NaN` hors domaine, `null` pour les valeurs non finies, coupure aux
  asymptotes.
  Fin : tests `compile`/`sample` verts (`log(-1)` → `null`, `1/x` coupé en 0,
  `x**3` non coupé).
- [x] 4. Écrire `PlotTwist.remarkablePoints` et `PlotTwist.intersections`.
  Fin : tests verts (`x**2-1` → ±1, extrema de `sin` en π/2 + kπ, intersection
  de `x` et `-x` en 0).
- [x] 5. Écrire `PlotTwist.toCsv`, `encodeState` et `decodeState`.
  Fin : tests verts (format `;` et virgule décimale, cellule vide pour `null`,
  ligne `# y = …`, aller-retour de l'état à l'identique).
- [x] 6. Construire l'UI de base : saisie, aperçu, tracé.
  Champ d'équation, rendu formaté cliquable, champs des paramètres fixes,
  tracé Plotly, axes initiaux, message d'erreur qui garde le dernier tracé.
  Fin : `tests/ui.test.mjs`, tests saisie/erreur/aperçu, verts.
- [x] 7. Ajouter l'étude d'un paramètre : sélection, curseur, référence.
  Clic sur un paramètre, curseur et champs min/max/pas, référence en
  pointillés, courbe vivante, axes fixes, bouton « Réinitialiser la
  référence », bouton « Ajuster », champs de fenêtre synchronisés avec le
  zoom.
  Fin : tests UI verts (clic → curseur ; curseur → 2 traces de y différents ;
  plage y inchangée).
- [x] 8. Ajouter les instantanés.
  Bouton « Figer » (8 au maximum, puis désactivé), légende, suppression,
  remise à zéro quand l'équation ou le paramètre change.
  Fin : tests UI verts.
- [x] 9. Ajouter le survol, les points remarquables et les exports.
  Survol avec écart, cases à cocher et marqueurs, bouton CSV (téléchargement
  de `plot-twist.csv`), bouton PNG.
  Fin : tests UI verts (marqueurs présents, contenu du CSV téléchargé, appel à
  l'export PNG).
- [x] 10. Ajouter l'état dans l'URL et l'aide-mémoire.
  `replaceState` throttlé, restauration au chargement, panneau repliable avec
  exemples cliquables.
  Fin : tests UI verts (rechargement avec hash → même équation, même
  paramètre, même valeur ; clic sur un exemple → champ rempli).
- [x] 11. Vérifier à la main dans un vrai navigateur.
  Ouvrir `index.html` (CDN réel) : rendu, fluidité du curseur, asymptotes de
  `tan`, export PNG.
  Fin : capture d'écran conforme et aucune erreur dans la console.
- [x] 12. Faire les vérifications finales.
  Pas de CLAUDE.md dans le repo, donc la vérification se limite à la suite
  complète.
  Fin : `npm test` entièrement vert.
