# Sunrise (ex-Méso) : note de reprise

PWA mobile de programmation et de suivi sportif, en français et en kilos. Le code de ce dossier est complet et
fonctionnel : ne pas réécrire l'application, partir de l'existant. `README.md` couvre le lancement, Supabase, le
déploiement, le modèle de données et les points d'extension.

## Relancer en localhost

Node.js 22 ou plus (construit avec 26.15.0). Sous PowerShell, utiliser `npm.cmd`.

1. `npm.cmd ci` : installe les versions exactes de `package-lock.json` (`node_modules` n'est pas dans l'archive)
2. `npm.cmd run build`
3. `npm.cmd run preview -- --port 4173`, puis http://localhost:4173 (hors ligne compris)

Pour modifier le code : `npm.cmd run dev`, http://localhost:5173. Contrôles : `npm.cmd test` (79 tests) et
`npm.cmd run build` (types compris). La configuration `apercu` de `.claude/launch.json` sert la version construite.

## Règles du produit

- Poids de corps : pesées et objectif dans Analyse > Poids seulement (demande du 26/12). Ni RPE, ni sommeil, ni nutrition. Aucune conversion d'unités.
- Le repos se définit uniquement à la création. Pendant la séance, on ne saisit que des chiffres, série par série.
- Prévu et réalisé toujours côte à côte. Une série se valide en un geste.
- Usage en salle : une main, gros champs, réseau faible. Tout doit marcher hors ligne.
- Un seul utilisateur au départ, mais ouvert à d'autres sports et utilisateurs.

## Décisions à conserver

- Local d'abord : toute écriture passe par `src/db/repo.ts` (horodatage, `dirty`, réveil de la synchro).
- Démarrer une séance copie le prévu : modifier le programme ne réécrit jamais l'historique.
- Suppressions douces (`deleted: 1`), pour qu'elles se synchronisent.
- Bibliothèque de départ à identifiants fixes et date ancienne : pas de doublon entre appareils.
- 1RM : seulement sur les séances test (`SetLog.test`, demande du 26/12) ; Epley par défaut, séries de 1 à 12 reps, charge telle
  quelle à 1 rep. Exercice jamais testé : pas de 1RM, une phrase invite à faire un test.
- Distance, durée et allure sont liées : deux valeurs donnent la troisième (`src/domain/execution.ts`).
- Mise à jour de la PWA par bouton (`registerType: 'prompt'`), jamais pendant une séance.
- Graphiques à une seule série, bleu `--series` validé en clair et en sombre. Jaune = action, vert = réalisé.

## Bêta 0.1 (review 1)

- Charte Sunrise « Signal » : tokens dans `design/sunrise/tokens/` (variables `--sr-*`), aucune couleur en dur.
  Thème Auto / Clair / Nuit dans Réglages, propre à l'appareil (`src/ui/theme.ts`, attribut `data-theme`).
- 3 onglets : Séance, Programme (Planning / Exercices), Analyse (Général / Suivi / Exercices / Poids).
- Bibliothèque figée (`builtin`, `locked`) : mise à jour en modifiant `src/db/seed.ts` puis en augmentant
  `LIBRARY_VERSION` ; `refreshLibrary` réécrit la bibliothèque au lancement. Un exercice créé peut être figé.
- « Mésocycle » s'affiche « cycle » (le code garde `mesocycle`).
- Données de démo : `npm run demo` → `demo/sunrise-demo.json`, à importer en localhost seulement.

## Review 2

- Onglet Timer : fractionné modulable (`src/domain/timer.ts`, déroulé testé), timers enregistrés (table `timers`,
  modèles figés dans `seed.ts`), chronomètre avec tours. Heures stockées, pas de compteurs (comme le repos).
- Fiche exercice `/programme/exercices/:id` : À propos (champs visibles, désactivés), Historique, Progrès.
- Course : chaque type de course est un exercice figé de la catégorie Course ; analyse « Course » dans Analyse.
- Démo : `src/db/demo.ts` (datée du jour), chargée par `loadDemo.ts` si `VITE_DEMO=1` ; augmenter `DEMO_VERSION` pour la recharger.

## Review 3

- Séance : logo SUNRISE (`SunriseLogo` dans `src/ui/index.tsx`), date dessous en italique ; bouton « Course GPS ».
- Timer : une étape peut être « Fait ? » (`TimerStep.manual`, durée 0) : le déroulé attend la validation avant le repos.
- Analyse : sélecteur d'exercice avec recherche, filtres par catégorie, exercices triés par séries (`ExerciseSelect`).
- Course GPS `/course` (`src/features/course/`, calculs testés dans `src/domain/gps.ts`) : trace et splits enregistrés
  dans `SessionLog.track`. En PWA, iPhone verrouillé = plus de position ; les trous sont reliés en ligne droite et
  signalés. Le GPS en arrière-plan demande une app native (Capacitor). Refusé dans l'aperçu claude.ai.
- Illustrations : 23 exercices, images wger.de (licences CC, auteur crédité) dans `public/exercices`, liste dans
  `src/db/exerciseImages.ts`. Écartées : filigranes, IA, et images sans rapport (adducteurs, pectoraux, courses).

## Review 4

- En-tête commun `BrandBar` (`src/ui/BrandBar.tsx`, `<Page brand>`) : réglages à gauche, SUNRISE, date en italique, sur
  Séance, Programme et Analyse.
- Timer : plus d'onglet ; bouton entre « Séance libre » et « Course GPS » dans Séance (l'onglet Séance reste allumé).
- Bilan de séance : distance et allure moyenne dans le premier bandeau quand des séries ont une distance.
- Illustrations : même cadre 4:3 pour toutes, légende courte « Auteur, wger.de » ; sources réunies dans Réglages.

## Review 5

- En-tête des onglets : nom de l'onglet à gauche, puis synchro, logo SUNRISE et date, réglages à droite (`<Page brand>`).
- Séance : Séance libre, Timer et Course GPS en haut. Analyse : toile d'araignée avant le volume par semaine.
- Modèles de cycle : `Mesocycle.template`, semaines datées de 2001 (`TEMPLATE_MONDAY`), copie par `copyMesocycle`
  (testé). « Enregistrer comme modèle » sur un cycle, « Utiliser ce modèle » ou « Partir de » dans Nouveau cycle.
- Charte des illustrations : `docs/charte-illustrations.md` (proposition, l'Annexe 5 n'a pas été fournie).

## Review 6

- Rangées de puces : `ScrollRow` (flèches quand des éléments sont cachés), dans Analyse et la bibliothèque.
- Qualités développées : vue « Semaine par semaine » (barres empilées par catégorie, `WeekStack`).
- Bibliothèque : catégorie et recherche dans l'adresse (`?cat=…&q=…`) ; la fiche exercice y revient.
- Illustrations : dessin au trait uniquement (choix de l'utilisateur) ; 11 exercices, script de préparation hors dépôt.

## Review du 26/12

- Muscles sollicités retirés de l'appli (fiche, formulaire, crédits). `Exercise.muscles` reste dans les types : les
  muscles déjà saisis sur les exercices perso ne sont pas effacés.
- Animations des exercices : © Gym visual, usage privé, **jamais dans le dépôt ni sur le site** (tous deux publics).
  `scripts/animations.mjs` prépare un fichier depuis exercises-dataset (correspondances dans `SOURCES`) ; l'utilisateur
  l'importe dans Réglages. Table `animations`, hors synchronisation et sauvegarde. Sinon, les dessins wger s'affichent.
- Bibliothèque : 46 exercices ajoutés (91 en tout), 11 sans animation fidèle.

- `ExerciseSelect` (Analyse > Exercices) : « Tous » ouvre toute la bibliothèque (« Déjà faits » avec
  la dernière série, puis « Jamais faits »), les 8 derniers exercices faits à côté.
- Analyse > Poids (`src/features/poids/`, calculs dans `src/domain/weight.ts`) : table `weighIns`, une pesée par jour
  (identifiant `poids-AAAA-MM-JJ`), objectif final dans `Settings.weightGoal`, fourchettes min/max par semaine
  et par mois dans la table `weightRanges` (une par période, zones grises sur la courbe). Démo complétée sans augmenter `DEMO_VERSION`,
  pour ne pas effacer les appareils : « Recharger les fausses données » dans Réglages les montre.

## Revue de design du 26/12 (REVUE_UI.md)

Un commit par point (H1 à H7, M1 à M13, B1 à B11) : `git revert` pour en annuler un seul.
- Refonte « unslop » annulée le même jour : ne pas reproposer moins de rouge, titres allégés ou boutons en filet gris.
- Bilan d'un exercice : un seul composant, `ByExercise` (Analyse > Exercices, fiche > Résultats, et en séance).
- Programme : « Cette semaine » en tête, cycles passés repliés, calendrier sur 12 mois glissants (`YearGantt`).
- Contours de ce qui se touche ou se remplit : `--edge` (3:1 au moins) ; `--line` reste pour les séparateurs.
- En séance, `.exercise-head` se colle sous l'en-tête, qui doit garder 64 px de haut.
- Deux `vite build` en même temps s'annulent : les lancer l'un après l'autre.

## Analyse réorganisée (26/12, soir)

- Sous-onglets : Général (toile, course, volume), Suivi `/analyse/suivi` (indicateurs, puis historique par date),
  Exercices `/analyse/exercices?exercice=…` (progression des charges, puis `ByExercise`), Poids. Une analyse globale
  choisit son sous-onglet par `tab` (`src/analyses/types.ts`).
- Suivi (`src/domain/tracking.ts`, testé) : séances terminées par semaine et par mois, face au programme (faites,
  manquées, à venir). Une séance prévue faite un autre jour compte comme faite.
- Complétion d'une séance : moyenne des séries prévues, séries en plus ignorées. Trois calculs au choix, `Settings.completion` :
  volume (par défaut), séries, objectifs. Rien de prévu = pas de complétion.
  Par semaine et par mois, une séance manquée compte 0 % (demande de l'utilisateur) ; une séance à venir ne compte pas.
- Évolution : par semaine, un carré par séance prévue ou faite hors programme (`Slot`), 7 par ligne ; par mois, un camembert par
  semaine (une semaine appartient au mois de son lundi). État lisible sans la couleur : chiffre, croix, pointillé.
- Séance libre (`isFree`) : ni colonne « Prévu », ni « En plus », ni complétion.
- Séance en cours : plus de rappel « Dernière fois ». L'icône de l'exercice ouvre `ExerciseInfo` (le contenu de la
  fiche) dans une fenêtre, sans lien qui ferait quitter la séance.

## Pièges déjà rencontrés

- `useEffect(() => window.scrollTo(0, 0))` donne un écran blanc : les navigateurs récents renvoient une promesse.
- Le navigateur intégré de Claude refuse le service worker du site en ligne, alors qu'Edge l'accepte. Tester le
  hors-ligne en localhost ou dans un vrai navigateur.
- Le chrono de repos ne peut pas sonner téléphone verrouillé.
- Une chaîne vide dans `.env.local` équivaut à « pas de Supabase » : l'application reste locale.

## État

- En ligne, publique, sans Supabase : https://sweet-souffle-65be6d.netlify.app
- Garder cette adresse : les données locales du téléphone y sont liées. Publier via **Upload a new version** dans le
  même projet Netlify, et demander l'accord de l'utilisateur avant.
- Vérifié : parcours complet au format téléphone, hors-ligne dans Edge, synchronisation face à un faux serveur
  Supabase utilisant le vrai `supabase/schema.sql`.
- Pas encore vérifié : vrai téléphone, vrai projet Supabase.
- Nom officiel : Sunrise. Version de démonstration : `VITE_DEMO=1 npm run build` (fausses données au premier lancement).
- Suite possible : activer Supabase (étapes dans `README.md`), puis republier.

Les séances saisies ne sont pas dans ce dossier. Elles restent dans chaque navigateur ou téléphone ; transfert par
Réglages > Exporter mes données, puis Importer une sauvegarde.
