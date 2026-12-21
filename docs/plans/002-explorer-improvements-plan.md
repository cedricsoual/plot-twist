---
spec: docs/specs/002-explorer-improvements.md
date: 2026-12-21
---

# Plan : Variable configurable, droites déplaçables, sessions, intersections au CTRL, zéros approchés

## Reprise
Prochaine tâche : aucune. Plan terminé ; npm test vert (59 tests), contrôle avec le vrai CDN (bureau et mobile) sans erreur console. Restent à vérifier à la main : CTRL + clic réel sur Mac et glisser au doigt.

## Compléments à la spec
- Le panneau « Variable » est un `section.panel` placé avant « Équation ». Ses
  champs sont `#var-0` et `#var-1` (`#var-1` seulement en 3D), et son message
  d'erreur est `#var-error`. C'est cohérent avec `#expr` et `#error`.
- Le bouton Session s'appelle `#session-toggle`, son menu `#session-menu`, ses
  entrées `#session-save` et `#session-open`, et son champ fichier caché
  `#session-file`. C'est calqué sur l'export.
- Il n'y a pas de confirmation à l'ouverture d'un fichier, qui remplace l'état
  courant : la reprise auto et l'URL rendent l'action peu risquée.
- Les intersections CTRL utilisent le meta de trace `ctrl-inter`, et la
  sélection est gardée dans la variable de module `ctrlSel` (liste d'ids de
  courbe). Les tests s'appuient sur les metas existants.
- Le `title` « valeur approchée (calcul numérique) » s'applique aussi au point
  épinglé aimanté. Le texte de l'épingle commence par « ≈ ».

## Tâches
- [x] 1. Cœur : `renameVar(expr, from, to)`
  Renommage par tokens identifiants, exposé dans `window.PlotTwist`.
  Fin : nouveaux tests `renameVar` verts dans `core.test.mjs`.
- [x] 2. Cœur : racines doubles et contacts tangents
  `remarkablePoints('zeros')` ajoute les extrema où |f| ≤ tol et fusionne les
  doublons. `intersections()` en profite. Le test « limite connue » est inversé.
  Fin : tests `(x-1)**2`, `x**2`, tangence `x**2`/`0`, `x**2 + 1e-3` sans zéro et
  `floor` verts.
- [x] 3. Variable par onglet
  Ajoute `state.vars` (sérialisé et validé), le panneau Variable, la validation,
  le renommage de l'équation et des figées, et les libellés : axes, droites,
  `parseLineEq`, survol, épingles, CSV, θ min/max, aide.
  Fin : test UI (renommage, refus d'un paramètre, axe et CSV, URL) vert.
- [x] 4. Glisser des droites figées
  Ajoute le seuil de 6 px, le curseur resize, la mise à jour en direct, et aucune
  droite guide ni épingle pendant le glisser.
  Fin : test UI de glisser (valeur et champ mis à jour, pas de droite guide) vert.
- [x] 5. Sessions
  Ajoute le menu Session, l'enregistrement et l'ouverture `.json`, et la reprise
  auto dans localStorage (le hash reste prioritaire).
  Fin : tests UI (aller-retour fichier, fichier invalide, reprise sans hash,
  priorité du hash) verts.
- [x] 6. Intersections CTRL/⌘
  Ajoute la sélection de paire, la mise en évidence, la trace `ctrl-inter`, le
  recalcul au curseur, l'effacement (Échap, clic, onglet, suppression), le
  blocage du menu contextuel et le message « aucune intersection ».
  Fin : tests UI pour CTRL et ⌘ (traces, recalcul, Échap, pas d'épingle) verts.
- [x] 7. Aimantation sur les zéros, et « ≈ »
  Le survol et l'épingle utilisent le zéro s'il est à moins de 8 px. « ≈ » et
  l'infobulle s'ajoutent sur les zéros, les intersections et les épingles
  aimantées.
  Fin : tests UI (épingle aimantée à y = 0 avec « ≈ », étiquettes « ≈ ») verts.
- [x] 8. Documentation
  Met à jour le README (Fonctionnalités) et l'aide-mémoire, et retire la note
  « racine double non détectée ».
  Fin : README et aide relus, sans mention obsolète.
- [x] 9. Vérification finale
  Lancer `npm test`, puis faire un contrôle manuel en navigateur avec le vrai
  CDN : glisser à la souris, CTRL et ⌘ + clic sur Mac, aucune erreur console.
  Fin : `npm test` vert et contrôle manuel OK.
