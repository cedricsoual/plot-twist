---
title: Variable configurable, droites déplaçables, sessions, intersections au CTRL, zéros approchés
status: implemented
labels: [ready-for-agent]
date: 2026-12-21
---

## Problem Statement
La variable est imposée (`x`, `θ`, `x, y`). Une droite figée ne se déplace qu'en
retapant sa valeur. On ne peut pas enregistrer une session dans un fichier, et
une session n'est pas reprise à l'ouverture sans le lien. Les intersections ne
sont calculées qu'entre la courbe vivante et les figées, jamais entre deux
courbes choisies. Les zéros sans changement de signe (racines doubles) ne sont
pas trouvés, et le survol ou l'épinglage près d'un zéro donne une valeur
échantillonnée (`y = 0,003…`) au lieu du zéro. Enfin, rien ne distingue une
valeur approchée d'une valeur exacte.

## Solution
- Un champ **Variable** en tête de chaque onglet, au-dessus d'« Équation ».
  Changer le nom renomme la variable dans l'équation.
- Les droites figées se déplacent en les glissant dans le graphe.
- Les sessions s'enregistrent dans un fichier `.json` et s'ouvrent depuis un
  fichier. La dernière session est reprise automatiquement à l'ouverture.
- CTRL ou ⌘ + clic sur deux courbes affiche leurs intersections approchées.
- Les zéros comprennent les racines doubles. Le survol et l'épinglage
  s'aimantent sur les zéros proches.
- Les zéros et les intersections sont affichés avec « ≈ » et une infobulle
  « valeur approchée (calcul numérique) ».

## User Stories
1. En tant qu'utilisateur, je tape `t` comme variable en Cartésien : `a*x`
   devient `a*t`, et les axes, les droites, le survol et le CSV affichent `t`.
2. En tant qu'utilisateur, si je propose comme variable un paramètre déjà utilisé,
   une fonction, `pi` ou `e`, le champ refuse et l'explique, et rien ne change.
3. En tant qu'utilisateur, je glisse une droite figée verticale ou horizontale
   pour la déplacer, et son champ texte suit.
4. En tant qu'utilisateur, j'enregistre ma session dans un fichier et je la rouvre
   plus tard (ou sur une autre machine) avec tous les champs remplis.
5. En tant qu'utilisateur, je ferme puis rouvre la page sans lien et je retrouve
   ma dernière session.
6. En tant qu'utilisateur, je fais CTRL/⌘ + clic sur deux courbes (vivante ou
   figées) et je vois leurs intersections avec leurs coordonnées. Elles suivent le
   curseur, et Échap les efface.
7. En tant qu'utilisateur, la case « Zéros » trouve aussi le zéro de `(x-1)**2`.
8. En tant qu'utilisateur, en survolant ou en cliquant près d'un zéro, je lis
   le zéro approché, pas un point échantillonné.
9. En tant qu'utilisateur, je vois au « ≈ » qu'une coordonnée est approchée,
   et l'infobulle me le confirme.

## Implementation Decisions

### 1. Variable par onglet
- État : `state.vars = { cart: ['x'], polar: ['θ'], surf: ['x', 'y'] }`. Il est
  sérialisé (URL, fichier, reprise auto) et validé au `restore`. En Polaire,
  la valeur par défaut `θ` garde l'alias `theta`. Un autre nom n'a pas d'alias.
- UI : un petit panneau « Variable » placé au-dessus d'« Équation », avec un
  champ (deux en 3D). La valeur est validée à `change`, pas à chaque frappe.
- Noms acceptés : un identifiant au sens du parseur. Sont refusés : les
  fonctions, les constantes (`pi`, `e`), le nom du membre de gauche de l'onglet
  (`y`, `r`, `z`), un paramètre présent dans l'équation ou les figées de
  l'onglet, et en 3D le nom de l'autre variable. En cas de refus, le champ passe
  en rouge avec un message en français, et l'état ne change pas.
- Renommage : le cœur expose une fonction pure `renameVar(expr, from, to)`.
  Elle travaille sur les tokens identifiants, pas sur une regex de sous-chaînes :
  `exp(x)` devient `exp(t)`, et `xmax` comme paramètre n'est pas touché. Elle
  s'applique à l'équation de l'onglet et aux `expr` de ses figées.
- Tout ce qui affiche la variable suit son nom : titres d'axes, étiquettes et
  saisie des droites verticales (`t = 3`, que `parseLineEq` accepte aussi),
  survol, points épinglés, CSV (`xName`), libellés « θ min/max » en Polaire.
  L'aide-mémoire est mis à jour.

### 2. Glisser une droite figée (Cartésien)
- Le glisser est géré par l'app, pas par `edits.shapePosition` de Plotly, parce
  que le clic dans le graphe crée déjà des droites guides.
- Si on appuie (souris ou toucher) à moins de 6 px d'une droite figée, un
  glisser commence. Il ne crée ni droite guide ni épingle. Le curseur est
  `col-resize` pour une verticale et `row-resize` pour une horizontale.
- Pendant le glisser, la droite et son champ texte se mettent à jour. Au
  relâchement, l'URL et la reprise auto sont mises à jour.

### 3. Sessions
- Un nouveau bouton icône « Session » dans la barre du haut ouvre un menu
  popover, comme l'export, avec deux entrées :
  - « Enregistrer la session » télécharge `plot-twist-session-AAAA-MM-JJ.json`,
    qui contient `{ app: 'plot-twist', version: 1, state: serialize() }`.
  - « Ouvrir une session… » ouvre un `<input type="file" accept=".json">`. Le
    fichier est appliqué comme un hash au chargement : `restore`, puis nouvelle
    analyse et nouveau tracé. Un fichier invalide affiche un message, et
    l'état ne change pas.
- Reprise auto : la clé localStorage `plot-twist-session` est écrite en même
  temps que l'URL (même temporisation). Au chargement, un hash valide est
  prioritaire. Sans hash, la session localStorage est utilisée, sinon l'état
  par défaut. Tous les accès sont dans un try/catch.

### 4. Intersections au CTRL/⌘ (Cartésien)
- CTRL + clic ou ⌘ + clic sur une courbe (vivante ou figée) la sélectionne, et
  la courbe sélectionnée est mise en évidence (trait plus épais). La deuxième
  sélection complète la paire et affiche ses intersections. Un nouveau
  CTRL/⌘ + clic après une paire recommence une sélection. CTRL/⌘ + clic sur la
  courbe déjà sélectionnée la désélectionne.
- Un CTRL/⌘ + clic ne crée ni épingle ni droite guide. Le menu contextuel est
  bloqué sur le graphe quand CTRL est appuyé, car CTRL + clic vaut un clic droit
  sur Mac.
- Calcul : `intersections()` du cœur sur la fenêtre x courante, avec `state.n`,
  en tenant compte des contacts tangents (§5). Il est refait quand le curseur ou
  la fenêtre changent. Les marqueurs « x » utilisent la couleur
  `--mark-inter`. S'il n'y a aucune intersection, un message discret
  « aucune intersection dans la fenêtre » s'affiche dans la zone de lecture.
- La sélection est effacée par Échap, par un clic simple dans le graphe (qui
  garde aussi son effet habituel), par un changement d'onglet ou par la
  suppression d'une des deux courbes. Elle n'est pas sérialisée.

### 5. Zéros approchés
- Racines doubles : `remarkablePoints(…, 'zeros', f)` cherche aussi les extrema
  locaux où la valeur est proche de 0, avec `|f(x*)| ≤ tol`. `tol` est relatif à
  l'amplitude de l'échantillon : 1e-8 · max|y|, à calibrer avec les tests. Les
  doublons avec les zéros à changement de signe sont fusionnés.
  `intersections()` en profite, ce qui couvre les courbes tangentes. Le garde
  « fonction nulle sur un intervalle » reste.
- Aimantation : au survol (zone de lecture) et au clic d'épinglage, si un zéro
  d'une courbe tracée est à moins de 8 px horizontaux du pointeur, on utilise le
  zéro (x*, 0) à la place du point échantillonné. Le zéro est calculé même si la
  case « Zéros » est décochée.

### 6. Indication « approché »
- Les coordonnées des zéros (case et aimantation) et des intersections (case et
  CTRL) sont préfixées par « ≈ », par exemple `≈ (1,414 ; 0)`. Le survol du
  marqueur, ou le `title` de l'épingle dans la liste, affiche « valeur approchée
  (calcul numérique) ». Les marqueurs et leurs couleurs ne changent pas.

## Testing Decisions
- Les tests portent sur le comportement externe. La logique pure va dans
  `core.test.mjs` via `window.PlotTwist`, et l'interaction dans `ui.test.mjs`
  (Playwright, Plotly servi depuis `node_modules`). On réutilise les helpers
  existants (`openPage`, `settle`, `traces`, `typeExpr`).
- Cœur :
  - `renameVar` : identifiants seulement, avec fonctions, préfixes `np.` et
    sous-chaînes.
  - Zéros de `(x-1)**2` et de `x**2`. Le test « racine double non détectée
    (limite connue) » s'inverse.
  - Intersection tangente de `x**2` et `0`.
  - Pas de faux zéro pour `x**2 + 1` ni pour `floor`.
- UI :
  - Variable : renommage, refus d'un paramètre, axe et CSV, persistance dans
    l'URL.
  - Glisser une droite : valeur et champ texte mis à jour, pas de droite guide
    créée.
  - Session : fichier téléchargé puis rouvert (`setInputFiles`), état identique ;
    reprise auto sans hash ; le hash est prioritaire.
  - CTRL + clic et ⌘ + clic : traces d'intersection, recalcul au curseur,
    Échap ; pas d'épingle créée.
  - Aimantation de l'épingle sur un zéro.
  - Présence de « ≈ » dans les étiquettes.
- Limites :
  - Les tests synthétisent clics et glisser à des coordonnées calculées. Ils ne
    voient pas un seuil de 6 px ou de 8 px inconfortable en usage réel, ni le
    comportement tactile réel.
  - Ils vérifient la présence de « ≈ » et du `title`, pas que l'infobulle est
    effectivement visible.
  - Un `tol` trop large passerait les tests choisis tout en créant des faux zéros
    sur d'autres fonctions. Il faut donc prévoir au moins un cas proche de zéro
    sans racine, comme `x**2 + 1e-3`.

## Out of Scope
- Le « ≈ » sur les extrema : ils sont aussi approchés, mais ne font pas partie
  de la demande.
- La sélection CTRL depuis la liste « Courbes ».
- Les intersections en Polaire et en 3D.
- Les sessions nommées multiples dans le navigateur.
- Le glisser des droites hors Cartésien. Il n'existe de droites qu'en Cartésien.

## Further Notes
- `θ` et `theta` : si l'utilisateur remet `θ`, l'alias `theta` revient. On ne
  renomme pas `theta` en `θ` dans l'équation.
- Le changement de nom de variable passe par `refresh` des paramètres : les
  paramètres partagés entre onglets se recalculent, et un nom libéré redevient
  un paramètre possible ailleurs.
- La reprise auto peut surprendre après l'ouverture d'un lien partagé puis la
  fermeture de la page. C'est le comportement voulu : la dernière session
  visitée est reprise.
- Le seuil de 6 px du glisser doit être prioritaire sur le clic de création de
  droite guide, mais ne doit pas empêcher d'épingler une courbe qui croise la
  droite. En cas d'ambiguïté, la droite figée gagne.

## Session questions / réponses
Les questions posées pendant la conception, dans l'ordre. Chaque option proposée est listée, et la réponse choisie est en gras, précédée de « sélectionné → ».

### 1. Point 1 (choix de la variable) : quelle portée selon l'onglet ? Aujourd'hui, Cartésien utilise x, Polaire utilise theta/θ et 3D utilise x et y.
- **sélectionné → Par onglet (recommandé)** : 1 lettre en Cartésien et en Polaire, 2 en 3D ; axes, droites et CSV suivent
- Cartésien seulement : Polaire et 3D ne changent pas
- Une lettre commune : partagée par les onglets ; en 3D, y reste la 2e variable

### 2. Point 2 : chaque droite figée a déjà un champ texte modifiable (« x = 3,2 »). Que veux-tu de plus ?
- **sélectionné → Glisser dans le graphe (recommandé)** : on attrape la droite à la souris ou au doigt, le champ suit
- Champ plus visible : le champ suffit, il faut juste le rendre évident
- Les deux

### 3. Point 3 : l'état est déjà enregistré dans l'URL. Quel type de sauvegarde veux-tu en plus ?
- Fichier .json (recommandé) : enregistrer puis rouvrir un fichier
- Sessions nommées : liste de sessions dans le navigateur
- Reprise automatique : à l'ouverture, on retrouve la dernière session
- **sélectionné → Fichier + reprise auto**

### 4. Point 4 : où se fait la sélection des deux courbes avec CTRL ?
- **sélectionné → Dans le graphe (recommandé)** : CTRL + clic sur deux courbes, vivante ou figées
- Dans la liste Courbes
- Les deux

### 5. Point 5 : dans quel cas les zéros manquent-ils ?
- Racines doubles (recommandé) : x**2 touche 0 sans changer de signe
- Au survol / épinglé : on lit un point échantillonné (y = 0,003…) au lieu du zéro
- **sélectionné → Les deux**

### 6. Point 6 : comment signaler discrètement que les points sont approchés ?
- **sélectionné → « ≈ » + infobulle (recommandé)** : « ≈ (1,414 ; 0) » et « valeur approchée » au survol
- Marqueur creux : avec une note dans la légende
- « ≈ » + marqueur creux

### 7. Point 4 : combien de temps les intersections obtenues avec CTRL restent-elles affichées ?
- **sélectionné → Jusqu'à Échap (recommandé)** : recalculées au curseur ; Échap ou un clic ailleurs les efface
- Épinglées : ajoutées aux points épinglés, fixes
- Tant que CTRL est appuyé

### 8. Point 1 : quand on change la variable (x → t), que devient l'équation déjà saisie ?
- **sélectionné → Renommer dans l'équation (recommandé)** : a*x devient a*t ; refus si le nom est déjà pris
- Laisser tel quel : x devient un paramètre

### 9. Point 4 : sur Mac, CTRL + clic fait un clic droit. Quelle touche accepter ?
- **sélectionné → CTRL ou ⌘ (recommandé)** : le menu contextuel est bloqué pour CTRL + clic
- ⌘ sur Mac, CTRL ailleurs
- CTRL seulement

### 10. Point 1 : quels noms de variable autoriser ?
- **sélectionné → Tout identifiant (recommandé)** : t, u, omega, x1… ; ni fonction, ni pi, ni e
- Une seule lettre

### 11. Comment veux-tu procéder ?
- Spec puis plan (recommandé)
- Implémenter directement
- Une feature à la fois
- **sélectionné → réponse libre** : « Je veux que tu me résumes la session q/a dans la spec docs/specs et que tu résumes la spec de manière concise également, ensuite tu fais un plan concis. »

### 12. Où placer les tests de ces 6 points ?
- **sélectionné → ui.test.mjs + core.test.mjs (recommandé)** : numérique dans le cœur, interaction avec Playwright
- ui.test.mjs seulement

### 13. Après la livraison : rouvrir une ancienne adresse (#s=…) ramène un vieil état au lieu de la dernière session. Que faire ?
- **sélectionné → URL propre + « Copier le lien » (recommandé)** : le lien est lu à l'ouverture puis retiré ; le partage passe par le menu Session
- Plus d'état dans l'URL : on supprime le partage par lien
- Garder, mais la session gagne : un lien partagé ne marcherait que sur un navigateur sans session

## Écarts à l'implémentation
Constatés lors de l'implémentation (2026-12-21).

### 1. Variable par onglet
- **Noms d'éléments** : le panneau « Variable » a les champs `#var-0` et `#var-1`, et le message `#var-error`. Le complément du plan est appliqué tel quel.
- **Pas de titre d'axe en Cartésien** : le nom de la variable apparaît dans l'onglet (`y(t)`), le survol, les droites, les épingles et le CSV, mais pas comme titre de l'axe x. Le graphe cartésien n'avait aucun titre d'axe, et en ajouter un aurait pris de la place sur la légende du bas. En 3D, les titres d'axes suivent les noms des variables.
- **Exemples de l'aide** : un clic sur un exemple remet les variables par défaut dans l'onglet, et les figées de l'onglet sont renommées en conséquence. Les exemples sont écrits avec `x`, `theta` et `y` : avec une variable `t`, `x` serait devenu un paramètre.
- **Saisie d'une droite** : seule la variable courante est acceptée (`t = 2`). `x = 2` est refusé quand la variable est `t`, car `x` est alors un paramètre possible.
- **theta ↔ θ** : passer de `θ` à `theta`, ou l'inverse, ne change que le nom affiché. L'équation n'est pas réécrite, puisque les deux noms sont des alias.

### 3. Sessions
- **Ouverture d'un fichier** : l'état est écrit dans localStorage, puis la page est rechargée. Si localStorage n'est pas disponible, l'état passe par le hash. Cela évite d'écrire une remise à zéro de l'état à part.
- **Adresse propre (décidé après la livraison, question 13)** : l'état n'est plus écrit en continu dans l'URL. Un lien `#s=…` est appliqué à l'ouverture, puis retiré de l'adresse. Pour partager, l'entrée « Copier le lien de partage » (`#session-link`) du menu Session copie le lien complet dans le presse-papiers, avec repli sur `prompt()`. Avec l'état écrit en continu, rouvrir une ancienne adresse (historique, favori, onglet restauré) ramenait un vieil état au lieu de la dernière session.
- **Fichier invalide** : le message passe par `alert()`. L'app n'a pas de zone de notification globale.
- **Noms d'éléments** : `#session-toggle`, `#session-menu`, `#session-save`, `#session-open` et `#session-file`. Le complément du plan est appliqué. Il n'y a pas de confirmation avant de remplacer l'état.

### 4. Intersections au CTRL/⌘
- **Noms** : la trace s'appelle `ctrl-inter` (« intersections (sélection) » dans la légende) et la sélection est gardée dans `ctrlSel`. Le complément du plan est appliqué. Les clés de courbe sont `live` et `snap:<index>`.
- **Effacement** : la sélection est aussi effacée par « Tout effacer » dans Courbes, pas seulement par la suppression d'une seule figée. Les index des figées changent dans les deux cas.
- **Message « aucune intersection »** : il s'affiche dans la zone de lecture, et le prochain survol le remplace. Il n'y a pas de zone de message dédiée, pour ne pas ajouter d'élément permanent sous le graphe.
- **Aide du graphe** : la ligne d'aide sous le graphe mentionne le glisser des droites et CTRL/⌘ + clic.

### 5. Zéros approchés
- **Survol aimanté** : la lecture affiche `x ≈ … (zéro, valeur approchée (calcul numérique))`, et les valeurs résiduelles sous 1e-9 s'affichent `≈ 0`. Sans cela, on lisait `1e-17` au lieu de 0.
- **Recherche locale** : l'aimantation échantillonne 33 points dans ±8 px autour du pointeur et réutilise `remarkablePoints` (changement de signe et racines doubles). Cela ne dépend pas de l'échantillonnage global.
- **Tolérance des racines doubles** : 1e-8 · max|y| de l'échantillon, comme dans la spec. Elle n'a pas eu besoin d'être recalibrée : `x**2 + 1e-3` et `x**2 + 1` ne donnent aucun faux zéro, et `sin(x)**2` donne bien kπ.

### 6. Indication « approché »
- **Épingle aimantée** : « ≈ » remplace « = » dans les coordonnées (`x ≈ 1,41421`, `y ≈ 0`), au lieu d'être placé en tête du texte comme le prévoyait le plan. L'épingle s'en lit mieux. L'infobulle passe par le `hovertext` de l'annotation et le `title` de la ligne dans la liste. Le drapeau `approx` est sérialisé avec l'épingle.
- **Extrema** : ils gardent le « = » et n'ont pas d'infobulle, conformément au périmètre.
