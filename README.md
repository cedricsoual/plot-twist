# Plot Twist

Traceur de courbes pour voir l'effet d'un paramètre sur une fonction. On tape
`a*exp(-b*x)`, on clique sur `b`, on bouge le curseur, et la courbe change en
direct. Pour comparer, on fige les états qui nous intéressent.

Tout tient dans un seul fichier, `index.html`, qu'on ouvre directement depuis le
disque. Il n'y a pas de build ni de serveur. L'interface est en français.

**En ligne :** https://cedricsoual.github.io/plot-twist/

## Utilisation

Ouvrir la version en ligne, ou `index.html` en local dans un navigateur. Il faut
une connexion Internet, parce que Plotly est chargé depuis le CDN jsDelivr.

1. Taper une expression en syntaxe Python, par exemple `a*exp(-b*x) + c*x**2`.
2. Cliquer sur un paramètre dans l'aperçu de l'équation pour lui donner un
   curseur.
3. Bouger le curseur : la **courbe vivante** suit.
4. Cliquer sur **Figer** pour garder l'état actuel (8 courbes figées au maximum).

## Fonctionnalités

- **Syntaxe** : `+ - * / ** %` et parenthèses ; fonctions `exp`, `log`,
  `log10`, `log2`, `sqrt`, `abs`, trigonométriques (directes, réciproques et
  hyperboliques), `floor`, `ceil` ; constantes `pi` et `e`. Les préfixes `np.`
  et `math.` sont acceptés. Tout identifiant autre que la variable est un
  paramètre.
- **Variable** : le panneau « Variable », en tête de chaque onglet, change son
  nom (`x`, `θ` et `x, y` par défaut). L'équation et les courbes figées sont
  renommées en même temps.
- **Vues** : cartésienne `y = f(x)`, polaire `r = f(θ)` et 3D `z = f(x, y)`, une
  par onglet.
- **Lecture** : valeurs au survol et écart entre la courbe vivante et les
  courbes figées. On peut épingler des points et ajouter des droites guides
  verticales ou horizontales. Une droite figée se déplace en la glissant.
- **Points remarquables** : zéros (racines doubles comprises), extrema et
  intersections, recalculés quand le curseur bouge. **CTRL/⌘ + clic** sur deux
  courbes affiche leurs intersections. Le survol et l'épinglage s'aimantent sur
  les zéros proches. Les valeurs approchées sont précédées de « ≈ ».
- **Style** : couleur et type de trait pour chaque courbe, thème clair ou
  sombre.
- **Export** (bouton ↓ de la barre du haut) : PNG, et CSV au format français (`;` et virgule décimale) qui
  s'ouvre directement dans Excel.
- **Session** (bouton dossier) : la page reprend automatiquement la dernière
  session du navigateur. On peut aussi enregistrer la session dans un fichier
  `.json` et la rouvrir depuis ce fichier.
- **Partage** : « Copier le lien de partage », dans le menu Session, copie un
  lien qui contient tout l'état. À l'ouverture, le lien est appliqué puis
  retiré de l'adresse : on ne retombe pas sur un vieil état en rouvrant une
  ancienne adresse.
- **Aide-mémoire** (bouton `?`) : les fonctions courantes, avec des exemples
  cliquables.
- **Plein écran** (icône de la barre du haut, ou touche `F`) : le
  graphe occupe tout l'écran, avec en bas le curseur du paramètre étudié et
  « Figer ». On en sort par le ✕ en haut à droite, Échap ou `F`.
- **Mobile** : en portrait, le graphe reste collé en haut pendant qu'on fait
  défiler les réglages. En paysage, le graphe et les réglages sont côte à côte.
  Les sections de réglages se replient, et seules Variable, Équation,
  Paramètres et Courbes sont ouvertes au départ.

## Développement

```sh
npm install
npm test             # tests headless (Playwright + node --test)
npm run test:headed  # navigateur visible + rapport dans test-results/report.html
```

Les tests chargent `index.html` en `file://`. Le CDN Plotly est intercepté et
servi depuis `node_modules`. Le cœur logique (parseur, échantillonnage, points
remarquables, CSV, état) ne dépend ni du DOM ni de Plotly, et il est exposé sur
`window.PlotTwist`.

## Arborescence

```
index.html     l'application (HTML, CSS et JS inline)
tests/         tests du cœur, de l'UI et smoke test
docs/specs/    spécification fonctionnelle
docs/plans/    plan d'implémentation
```

## Déploiement

Le site est publié par GitHub Pages depuis la racine de la branche `main` :
`index.html` est la page d'accueil. Chaque push sur `main` met le site à jour.
Le fichier `.nojekyll` demande à Pages de servir les fichiers tels quels, sans
passer par Jekyll.
