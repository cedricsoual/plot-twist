---
title: Traceur de courbes à paramètre variable
status: implemented
labels: [ready-for-agent]
date: 2026-12-16
---

## Problem Statement
On veut voir l'effet d'un paramètre sur une courbe `y = f(x)`, par exemple ce que
devient `a*exp(-b*x)` quand `b` varie. Il faut pour cela comparer visuellement la
courbe de départ et la courbe modifiée, et lire des valeurs précises. Le public
est double : pédagogique (explorer intuitivement) et technique (valeurs, points
remarquables, export). Les outils existants sont soit trop lourds, soit ne
gardent pas de référence pour comparer.

## Solution
Une page web locale, en un seul fichier HTML, avec une interface en français.
1. On tape l'expression en syntaxe Python.
2. La page trace la courbe et détecte les paramètres.
3. Un clic sur un paramètre dans l'aperçu formaté de l'équation fait apparaître
   son curseur.
4. Quand on bouge le curseur, la **courbe vivante** évolue en temps réel. On la
   compare aux **courbes figées**, que l'utilisateur crée lui-même avec
   « Figer ». Il n'y a pas de courbe de référence automatique.
5. On peut garder des états intermédiaires (« Figer »), lire les valeurs au
   survol, afficher les points remarquables, exporter en PNG ou CSV, et partager
   l'état complet par l'URL.

## User Stories
1. En tant qu'utilisateur, je veux taper `a*exp(-b*x) + c*x**2` et voir la
   courbe tracée aussitôt, sans installer quoi que ce soit.
2. En tant qu'utilisateur, je veux qu'une saisie invalide (dont `^`) produise un
   message clair en français, par exemple « utilisez ** pour la puissance »,
   sans casser le dernier tracé valide.
3. En tant qu'utilisateur, je veux cliquer sur `b` dans l'aperçu de l'équation
   pour le choisir comme paramètre étudié et obtenir son curseur. Les autres
   paramètres gardent un champ de valeur.
4. En tant qu'utilisateur, je veux bouger le curseur et voir la courbe vivante
   évoluer par rapport aux courbes que j'ai figées, avec des axes qui ne
   bougent pas. Seules la courbe vivante et mes courbes figées s'affichent.
5. En tant qu'utilisateur, je veux figer jusqu'à 8 états intermédiaires, chacun
   avec sa couleur et sa légende (`b = 2.5`). Ils restent intacts quand je
   change de paramètre étudié, de valeur fixe ou d'équation.
11. En tant qu'utilisateur, je veux régler la couleur et le type de trait de
    chaque courbe : vivante et instantanés.
12. En tant qu'utilisateur, je veux basculer entre un thème clair et un thème
    sombre avec un bouton.
13. En tant qu'utilisateur, je veux cliquer dans le graphe pour obtenir une
    droite verticale (puis horizontale au clic suivant) qui suit la souris, et
    la figer d'un double-clic pour pouvoir l'éditer (équation, couleur).
14. En tant qu'utilisateur, je veux cliquer sur une courbe pour épingler les
    coordonnées du point, reliées au point par un trait, et pouvoir supprimer
    ces étiquettes ensuite.
17. En tant qu'utilisateur, je veux basculer par onglets entre une vue
    cartésienne, polaire (r = f(θ)) et 3D (z = f(x, y)). Chaque onglet a sa
    propre équation et ses courbes figées, mais les paramètres restent les
    mêmes.
15. En tant qu'utilisateur technique, je veux régler le nombre de points
    d'échantillonnage.
16. En tant qu'utilisateur, je veux voir l'équation de chaque courbe dans la
    liste des courbes.
6. En tant qu'utilisateur technique, je veux lire au survol x, y de chaque
   courbe et l'écart entre la courbe vivante et chaque courbe figée.
7. En tant qu'utilisateur technique, je veux cocher zéros, extrema ou
   intersections et voir ces points avec leurs coordonnées, recalculés quand le
   curseur bouge.
8. En tant qu'utilisateur technique, je veux exporter le graphe en PNG et les
   points en CSV lisible directement dans Excel en français.
9. En tant qu'utilisateur, je veux copier l'URL et retrouver exactement la même
   vue à la réouverture ou chez quelqu'un d'autre.
10. En tant que débutant, je veux un aide-mémoire des fonctions courantes avec
    des exemples cliquables qui remplissent le champ.

## Implementation Decisions

**Livrable** : un seul fichier `index.html` (HTML, CSS et JS inline), sans étape
de build, à ouvrir directement depuis le disque (`file://`). Seule dépendance :
Plotly, chargé depuis le CDN
`https://cdn.jsdelivr.net/npm/plotly.js-dist-min@3.0.1/plotly.min.js` (URL
vérifiée). La page a donc besoin d'Internet à l'ouverture. Plotly fournit le
zoom, le déplacement, le survol et l'export PNG.

**Cœur logique** : il n'utilise ni le DOM ni Plotly et il est exposé sur
`window.PlotTwist`, pour l'UI comme pour les tests. Interface :
- `parse(source) → { ok: true, ast, params: string[] } | { ok: false, error: string, position?: number }`
  - Grammaire : sous-ensemble d'une expression Python.
    - Nombres : `2`, `2.5`, `1e-3`.
    - Opérateurs : `+ - * / **`, `%` et parenthèses.
    - Unaires : `+` et `-`. `**` est associatif à droite et plus prioritaire que
      le `-` unaire, donc `-x**2` vaut `-(x**2)`.
    - Appels de fonction.
  - `^` est refusé avec le message « Utilisez ** pour la puissance ».
  - La multiplication implicite (`2x`) est refusée : il faut écrire `*`.
  - Les préfixes `np.` et `math.` sont acceptés et ignorés (`np.exp` équivaut à
    `exp`).
  - Fonctions : `exp, log` (népérien), `log10, log2, sqrt, abs, sin, cos, tan,
    arcsin/asin, arccos/acos, arctan/atan, sinh, cosh, tanh, floor, ceil`.
  - Constantes : `pi`, `e`.
  - Variable : `x`.
  - Paramètre : tout autre identifiant, multi-lettres autorisé (`a`, `k1`,
    `omega`). `params` est trié par ordre d'apparition, sans doublon.
  - Un identifiant suivi de `(` qui n'est pas une fonction connue est une
    erreur (« fonction inconnue : foo »).
- `compile(ast) → (x, paramValues) → number`. Le résultat vaut `NaN` hors
  domaine, par exemple `log(-1)` ou `sqrt(-1)`.
- `sample(fn, paramValues, xmin, xmax, n) → { xs, ys }`. Par défaut `n = 1000`.
  Les valeurs non finies deviennent `null` : c'est un trou dans la courbe.
  Pour éviter un trait vertical parasite aux asymptotes (`1/x`, `tan`), on met
  `null` quand deux points consécutifs changent de signe et que leur écart
  dépasse un seuil relatif à la hauteur de la fenêtre y.
- `remarkablePoints({ xs, ys }, kind)`, avec `kind` parmi `zeros | extrema`.
  Les points sont détectés numériquement sur l'échantillon (changement de signe
  pour les zéros, changement de signe de la pente pour les extrema), puis affinés
  par dichotomie sur la fonction. `intersections(fnA, fnB, …)` détecte les zéros
  de `A − B`.
- `toCsv(series, equation) → string`. Première ligne : `# y = <équation>`.
  En-tête : `x;vivante;<label de l'instantané>…` (une colonne par
  instantané). Séparateur `;`, virgule décimale, cellule vide pour `null`.
- `encodeState(state) → string` et `decodeState(string) → state`, dans le hash
  de l'URL. L'état contient l'équation, les valeurs des paramètres, le paramètre
  étudié, les min/max/pas, la fenêtre x/y, les instantanés, les styles et
  les cases cochées.

**État et comportements de l'UI**
- Les valeurs par défaut d'un paramètre nouvellement détecté sont :
  valeur `1`, curseur de `-10` à `10`, pas `0.1`. On peut modifier la valeur,
  le min, le max et le pas au clavier.
- L'aperçu formaté sous le champ est un rendu HTML maison, sans KaTeX : `**`
  s'affiche en exposant, `*` devient `·`, `exp(u)` devient `e^u`. Chaque
  paramètre y est un élément cliquable. Le paramètre étudié est surligné.
- **Pas de courbe de référence** : choisir un paramètre ne trace rien de plus
  que la courbe vivante. Pour comparer, l'utilisateur fige lui-même les états
  qui l'intéressent. Une référence automatique avait été implémentée d'abord,
  puis retirée à la demande de l'utilisateur : elle s'affichait sans avoir été
  demandée et doublait les courbes figées.
- **Instantanés** :
  - le bouton « Figer » en ajoute un, 8 au maximum, puis il est désactivé ;
  - un instantané est **totalement figé** : il mémorise
    `{ expr, values, label, color, dash }`, c'est-à-dire l'équation et toutes
    les valeurs des paramètres au moment du clic ;
  - changer de paramètre étudié, de valeur fixe ou d'équation ne le modifie
    pas ;
  - on ne les supprime qu'à la main : un par un, ou tous avec le bouton
    « Tout effacer » ;
  - légende : `<param étudié> = <valeur>`, ou toutes les valeurs s'il n'y a
    pas d'étude en cours. Elle est préfixée par `<équation> : ` quand
    l'équation de l'instantané diffère de l'équation actuelle ;
  - « Figer » est disponible même sans paramètre étudié.
- **Panneau « Courbes »** : une ligne par courbe (la vivante, ou la courbe
  unique sans paramètre étudié, puis chaque instantané), avec :
  - un sélecteur de couleur natif ;
  - un type de trait (`solid` Plein, `dash` Tirets, `dot` Pointillés,
    `dashdot` Tiret-point, `longdash` Tirets longs) ;
  - un bouton ✕ pour les instantanés.

  Le style de la vivante (`styles.live`) et ceux des instantanés sont
  conservés dans l'URL. Valeurs par défaut : vivante `#1f77b4` en trait plein,
  instantanés de la palette en trait plein. L'épaisseur n'est pas réglable.
- **Liste des courbes** : chaque ligne affiche l'équation (`y = …`, en
  monospace) au-dessus de ses valeurs (`b = 0,5`, ou `vivante (b = 1,3)`).
- **Clics dans la zone de tracé** :
  - un clic est un appui-relâché de 4 px au plus ; au-delà, c'est un
    déplacement (pan) ;
  - un clic simple n'est traité qu'après 250 ms, pour le distinguer d'un
    double-clic ;
  - les clics sur la barre d'outils, la légende ou une étiquette sont ignorés.
- **Droite guide** : c'est une machine à états.
  - Au repos, un clic à 8 px au plus d'une courbe (vivante ou figée) épingle
    le point. Sinon, il crée une droite verticale en pointillés fins.
  - La droite suit la souris : x si elle est verticale, y si elle est
    horizontale. Un clic la fait basculer verticale ↔ horizontale.
  - Un double-clic la fige ; au repos, il fige directement une verticale.
  - Échap l'annule.
- **Droites figées** (`lines: { orient: 'v' | 'h', value, color, dash }`) :
  - elles sont tracées comme des formes Plotly, avec une étiquette
    `x = …` / `y = …` ;
  - le panneau « Droites » permet, pour chacune, de régler la couleur
    (`#d4a017` par défaut) et le trait (tirets par défaut), d'éditer
    l'équation et de la supprimer ;
  - l'équation accepte `x = <nombre>` ou `y = <nombre>`, avec un point ou une
    virgule décimale. Changer `x` en `y` fait basculer l'orientation. Une
    saisie invalide passe le champ en rouge, et la droite garde sa valeur.
- **Points épinglés** (`pins: { x, y, text, color, ax, ay }`, 30 au maximum,
  les plus anciens sont retirés au-delà) :
  - le point est accroché à l'abscisse la plus proche du clic sur la courbe,
    et marqué d'un disque de la couleur de la courbe ;
  - une étiquette Plotly reliée au point par un trait affiche
    `y = <équation> (<valeurs>)`, x et y ;
  - les informations sont **figées** : bouger un curseur ne les change pas ;
  - on peut déplacer l'étiquette à la souris (`edits.annotationTail`), et sa
    position est gardée ;
  - le panneau « Points épinglés » liste les points, avec ✕ et
    « Tout effacer ».
- **Échantillonnage** (`n`) : il se règle dans le dernier encart du panneau
  de gauche.
  - Contrôles : un curseur de 100 à 10 000 et un champ de 10 à 20 000.
    Une valeur hors bornes est refusée. Valeur par défaut : 1000.
  - L'encart affiche le pas résultant sur la fenêtre x.
  - `n` s'applique aux courbes, aux points remarquables, aux intersections et
    au CSV.
- **Mise en page** : le graphe est collant (`position: sticky`) et prend la
  hauteur de la fenêtre. La lecture au survol s'affiche sur une ligne sous le
  graphe, et non plus en surimpression. Pourquoi : la colonne de réglages, en
  s'allongeant, étirait le graphe au-delà de l'écran, et l'encart masquait
  les étiquettes et la barre d'outils.
- `lines`, `pins` et `n` sont conservés dans l'URL.
- **Trois onglets de visualisation** (`state.mode` : `cart`, `polar`, `surf`),
  dans l'en-tête : « Cartésien y(x) », « Polaire r(θ) », « 3D z(x, y) ».
  - **Ce qui est propre à chaque onglet** : son équation et ses courbes
    figées (`state.eq[mode] = { expr, snapshots, … }`). Le panneau « Courbes »
    montre celles de l'onglet actif.
  - **Ce qui est partagé** : les paramètres (valeurs, plages, paramètre
    étudié, par nom) et le style de la courbe vivante. Une valeur est
    conservée tant qu'une des trois équations utilise le paramètre. Le
    curseur n'apparaît que si le paramètre étudié figure dans l'équation de
    l'onglet actif.
  - **Variables** : `parse(source, vars)` reçoit `['x']` en cartésien,
    `['theta|θ']` en polaire (alias) et `['x', 'y']` en 3D. Tout autre nom
    est un paramètre : `y` est un paramètre en cartésien, `x` en polaire.
    `compile` donne `(v0, params, v1)`.
  - **Polaire** : `r = f(θ)`, tracé en `scatterpolar` avec des θ en radians.
    - Une valeur r < 0 est tracée en |r| à θ + π (convention mathématique).
    - θ va de 0 à 2π par défaut. Les champs θ min/max acceptent une
      expression constante (`4*pi`).
    - Le rayon maximal est calculé au premier tracé de l'équation (bornes
      robustes + 10 %), puis reste fixe ; « Ajuster » le recalcule.
    - L'infobulle donne θ et r (valeur signée).
    - Le CSV a les colonnes `θ;vivante;<figées>`.
  - **3D** : `z = f(x, y)`, tracé en `surface` sur une grille n × n.
    - Grille par défaut 60, de 10 à 200 : l'encart Échantillonnage règle ce
      nombre en 3D.
    - x et y vont de −5 à 5. La plage z est calculée puis figée comme en
      cartésien.
    - La surface vivante est colorée en dégradé autour de la couleur de la
      vivante. Une surface figée est unie, de sa couleur, avec une opacité
      de 0,55. Le type de trait est masqué.
    - La caméra est conservée entre les redessins (`uirevision`).
    - Pas de CSV en 3D.
  - **Restent cartésiens uniquement** : droites, points épinglés, points
    remarquables, lecture au survol sous le graphe et interactions de clic.
  - **URL** : `mode`, `polar` et `surf` sont conservés. `expr` et `snapshots`
    à la racine désignent toujours le cartésien, ce qui garde les anciens
    liens valides.
  - **Exemples** : l'aide-mémoire propose des exemples par onglet ; un clic
    bascule sur l'onglet de l'exemple.
- **Identité** : l'application s'appelle **Plot Twist**. C'est un jeu de
  mots : *plot* = tracer, *twist* = tordre la courbe avec un paramètre.
  - Devise en latin, `lang="la"` : « Varia · Compara · Intellege » (« fais
    varier · compare · comprends »), traduite en infobulle.
  - Le titre est en police à chasse fixe grasse, avec un dégradé bleu →
    violet → rose (plus clair en thème sombre) et un curseur `▍` rose qui
    clignote. Le clignotement est coupé si `prefers-reduced-motion`.
  - Le logo est un SVG inline : un carré arrondi en dégradé, une onde figée
    en pointillés, une onde vive, et un point jaune pour la valeur courante.
    Il bascule légèrement au survol.
  - Le favicon est une version simplifiée du logo, en data URI.
- **Thème clair / sombre** :
  - par défaut, la page suit le thème du système (`prefers-color-scheme`) ;
  - un bouton dans l'en-tête bascule le thème et mémorise le choix dans
    `localStorage` (`plot-twist-theme`), appliqué avant le rendu ;
  - les couleurs (y compris le fond, la grille, les axes et les marqueurs du
    graphe) sont des tokens CSS, redéfinis pour le thème sombre ;
  - les couleurs des courbes ne changent pas avec le thème.
- **Axes** : x vaut `[-10, 10]` par défaut. y est calculé automatiquement au
  premier tracé valide d'une équation (bornes des valeurs finies de la
  courbe vivante, avec une marge de 10 %), puis reste fixe pendant la variation.
  On peut zoomer et se déplacer à la souris, et des champs xmin/xmax/ymin/ymax
  sont synchronisés avec le graphe. Le bouton « Ajuster » recalcule y.
  Quand la vue change, on rééchantillonne sur la nouvelle fenêtre x.
- **Survol** : pour chaque courbe, on affiche x et y (« indéfini » si `null`),
  plus, pour chaque courbe figée, l'écart vivante − figée.
- **Points remarquables** : trois cases à cocher (Zéros, Extrema,
  Intersections vivante/figées : celles de la vivante avec chaque courbe
  figée). Les points s'affichent en marqueurs avec
  leurs coordonnées et sont recalculés à chaque changement. Zéros et extrema
  concernent la courbe vivante.
- **Export** : le bouton PNG passe par l'export Plotly. Le bouton CSV
  télécharge `plot-twist.csv`.
- **Aide-mémoire** : un panneau repliable liste les opérateurs, les fonctions et
  les constantes, avec des exemples cliquables comme `a*exp(-b*x)`,
  `a*sin(b*x + c)` ou `a*x**2 + b*x + c`.
- **Erreur de saisie** : le message s'affiche sous le champ et le dernier tracé
  valide reste à l'écran.
- L'URL est mise à jour avec `history.replaceState`, de façon throttlée pendant
  le glissement du curseur. Le hash est lu au chargement.

## Testing Decisions
- Il y a un seul point de test : des tests Node (`node --test`) pilotent
  `index.html` dans Chromium headless via Playwright. Playwright est une
  devDependency réservée aux tests. Le `package.json` ne sert qu'aux tests, ce
  qui est un écart assumé à la règle « sans build » : l'app elle-même n'en
  dépend pas.
- Ce qu'on teste, c'est le comportement observable, à deux niveaux :
  1. le cœur via `page.evaluate(() => window.PlotTwist…)` : précédence et erreurs
     du parseur, détection des paramètres, `NaN` et `null` hors domaine, coupure
     aux asymptotes, zéros, extrema et intersections sur des cas connus
     (`x**2 - 1` → ±1, `sin` → kπ), format CSV, aller-retour de l'état URL ;
  2. l'UI : saisie, clic sur un paramètre, déplacement du curseur, nombre de
     traces Plotly, figer et supprimer, message d'erreur, rechargement avec un
     hash.
- Le CDN Plotly est intercepté et servi depuis `node_modules`
  (`plotly.js-dist-min`, même version, en devDependency), pour que les tests
  tournent hors ligne et de façon déterministe.
- **Limites** :
  - Le rendu visuel n'est pas vérifié. Les tests lisent les données des traces
    (`gd.data`), pas les pixels. Un tracé invisible (couleur, axes) passerait.
  - Le contenu du PNG exporté n'est pas vérifié, seulement l'appel à l'export.
  - L'ouverture réelle en `file://` sans réseau n'est pas couverte, puisque le
    CDN est intercepté.
  - La fluidité du curseur n'est pas mesurée.

## Out of Scope
- Courbes paramétriques, polaires et implicites. Seule `y = f(x)` est traitée.
- Faire varier plusieurs paramètres à la fois : un seul paramètre est étudié.
- Exécuter du vrai Python (Pyodide).
- Multiplication implicite et notation LaTeX en saisie.
- Fonctionnement hors ligne, hébergement, comptes, sauvegarde côté serveur.
- Plusieurs équations différentes sur le même graphe.

## Further Notes
- `e` est une constante. Une expression qui veut un paramètre nommé `e` doit en
  choisir un autre nom : l'aide-mémoire le mentionne.
- Les points remarquables sont approchés numériquement. Une racine double comme
  `x**2` (pas de changement de signe) n'est pas détectée comme zéro. C'est une
  limite acceptée, également mentionnée dans l'aide-mémoire.
- Le seuil de coupure aux asymptotes est heuristique. Il est à ajuster sur `tan`
  et `1/x` pendant l'implémentation.
- Une expression sans paramètre trace une seule courbe, et il n'y a pas de
  curseur.
- Si le paramètre étudié disparaît de l'équation après une modification, la
  sélection est réinitialisée. Les instantanés, eux, restent.

## Écarts à l'implémentation
Constatés lors de l'implémentation (2026-12-16).

### Cœur logique
- **Signatures** :
  - `sample(fn, params, xmin, xmax, n, yspan?)` prend un `yspan` optionnel ;
  - `remarkablePoints(s, kind, f)` reçoit `f = x → y` ;
  - `intersections(fA, fB, xmin, xmax, n)` est sa forme complète.

  Pourquoi : la coupure aux asymptotes dépend de la hauteur de la fenêtre y,
  et l'affinage (dichotomie, section dorée) a besoin de la fonction, pas
  seulement de l'échantillon.
- **Coupure aux asymptotes** : un point est mis à `null` si les trois
  conditions sont réunies :
  - le signe change entre deux points consécutifs ;
  - `|Δy|` dépasse la hauteur de la fenêtre ;
  - la valeur au milieu des deux points n'est pas comprise entre eux.

  Pourquoi : le seul seuil `|Δy|` coupait à tort des fonctions continues et
  raides comme `1000*x`.
- **Extrema sur palier** : quand des échantillons consécutifs sont égaux, on
  regarde au-delà pour trouver le changement de pente. Pourquoi : avec un
  échantillonnage symétrique, les deux points qui encadrent l'extremum de
  `x**2 - 4` sont exactement égaux, et il n'était pas détecté.
- **Fonction identiquement nulle** :
  - plus de n/10 zéros exacts → la liste des zéros est vide ;
  - courbes confondues → aucune intersection.

  Pourquoi : sinon `0*x`, ou une courbe vivante égale à une courbe figée,
  affichait 1000 marqueurs.
- **Opérateur `%`** : il suit la sémantique Python (le signe vient du
  diviseur : `-7 % 3 = 2`), et `% 0` donne `NaN`. Pourquoi : c'est la
  cohérence avec la syntaxe Python choisie.
- **CSV** :
  - fins de ligne CRLF ;
  - BOM UTF-8 ajouté au téléchargement ;
  - les valeurs de l'en-tête sont aussi à virgule décimale (`b = 2,5`).

  Pourquoi : sans BOM, Excel FR affiche mal les accents de l'en-tête.
- **Message d'erreur** : il est suffixé de `(colonne N)`. Pourquoi : la
  position était déjà calculée par le parseur.

### Interface
- **Survol** : un encart en haut à droite du graphe affiche x, la vivante,
  et pour chaque instantané sa valeur et l'écart vivante − figée. Les valeurs sont calculées
  exactement à l'abscisse du pointeur, pas lues dans l'infobulle Plotly.
  Pourquoi : Plotly ne survole pas les points `null`, donc « indéfini » ne
  pouvait pas s'afficher. L'infobulle Plotly ne sert qu'aux marqueurs des
  points remarquables.
- **Ajustement automatique de y** : on prend les bornes min/max des valeurs
  finies, sauf si `max − min > 5 × (p99 − p1)` : on prend alors les centiles
  1–99. On ajoute ensuite 10 % de marge. Pourquoi : avec `1/x` ou `tan`, les
  bornes brutes écrasaient la courbe.
- **Plotly** :
  - double-clic désactivé ;
  - boutons « autoscale » et « reset » retirés de la barre d'outils ;
  - mode de glissement par défaut : déplacement.

  Pourquoi : ces actions contredisaient les axes fixes, et le bouton
  « Ajuster » les remplace.
- **Couleurs** :
  - la courbe vivante est en bleu `#1f77b4` ;
  - les instantanés utilisent 8 couleurs Plotly, sans le bleu :
    `#ff7f0e … #bcbd22`, plus `#17becf`.

  Pourquoi : il fallait éviter toute confusion entre la vivante et les
  instantanés.
- **Valeur saisie hors de la plage du curseur** : le min ou le max s'élargit
  pour l'inclure. Pourquoi : sinon le curseur et la valeur affichée se
  contredisaient.
- **Changement d'équation** :
  - les valeurs et les plages des paramètres de même nom sont conservées ;
  - le paramètre étudié reste sélectionné s'il existe encore.

  Pourquoi : la spec ne disait rien ; c'est la continuité la plus naturelle
  pendant la frappe.
- **Exemples de l'aide-mémoire** : un clic réinitialise les valeurs, les
  plages, l'étude et les instantanés. Pourquoi : c'est le complément du plan
  (paramètres par défaut).
- **État dans l'URL** : `#s=` + `encodeURIComponent(JSON)`, mis à jour au plus
  toutes les 200 ms. Un hash invalide donne l'état par défaut, avec l'équation
  `a*sin(b*x + c)`. Pourquoi : complément du plan ; l'état est trop petit pour
  justifier une compression.
- **Ordre des scripts** : le cœur logique est le premier `<script>`, avant le
  CDN Plotly et l'UI. Si Plotly ne charge pas, un message demande une
  connexion Internet. Pourquoi : complément du plan ; les tests du cœur ne
  dépendent pas de Plotly.

### Tests
- **Exécution** :
  - les tests ouvrent `index.html` en `file://` ;
  - le CDN est intercepté par `page.route` et servi depuis
    `plotly.js-dist-min@3.0.1` ;
  - versions : Playwright `1.66.0` ;
  - au premier lancement, il faut exécuter
    `npx playwright install chromium-headless-shell`.

  Pourquoi : complément du plan ; le navigateur headless de cette version de
  Playwright n'était pas en cache.
- **API de test** : `PlotTwist.getState()` est exposé en lecture, en plus de
  l'API prévue. Les traces Plotly portent un `meta` (`curve`, `ref`, `live`,
  `snap`, `zeros`, `extrema`, `inter`). Pourquoi : les tests identifient les
  courbes sans dépendre de leur libellé.
