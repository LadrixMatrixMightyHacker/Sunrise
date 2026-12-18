# Sunrise 0.2 : note de reprise

À donner à une nouvelle conversation avec l'archive `sunrise-0.2-source.zip` (même dossier). Le code est complet
et testé : partir de l'existant, ne rien réécrire. L'archive contient aussi `CLAUDE.md` (note technique détaillée,
review par review) et `README.md` (lancement, Supabase, modèle de données).

## 1. Où en est-on (16/12/2026)

- **Nom officiel : Sunrise** (anciennement « Méso »). Version **bêta 0.2**, après 6 reviews de l'utilisateur.
- Bêta publiée, avec les fausses données de démo, en aperçu claude.ai : https://claude.ai/artifact/1ZLPk1ZAHc4zrAksv2gV9N
- **Netlify n'est pas à jour.** https://sweet-souffle-65be6d.netlify.app sert encore l'ancienne version. Ne jamais
  republier sans l'accord explicite de l'utilisateur. Garder cette adresse, car les données du téléphone y sont liées.
  Pour publier : Netlify > même projet > « Upload a new version », avec un build **sans** `VITE_DEMO`.
- Toutes les versions de travail ont été faites dans le conteneur cloud, jamais sur le PC de l'utilisateur. Il a
  refusé l'accès à ses dossiers.

## 2. Relancer en localhost

Il faut Node.js 22 ou plus. Sous PowerShell, remplacer `npm` par `npm.cmd`.

1. Décompresser `sunrise-0.2-source.zip`, puis lancer `npm ci`.
2. Version normale : `npm run build`, puis `npm run preview -- --port 4173`, puis ouvrir http://localhost:4173.
3. Version démo (fausses données chargées au premier lancement) : `VITE_DEMO=1 npm run build`, puis la même
   commande preview. Sous PowerShell : `$env:VITE_DEMO=1; npm.cmd run build`.
4. Pour développer : `npm run dev` (http://localhost:5173).
5. Contrôles : `npm test` doit donner **49 tests verts**, et `npm run build` vérifie aussi les types.

Pour republier l'aperçu claude.ai : faire le build démo, retirer `sw.js` et `workbox-*.js` de la copie, ajouter une
balise meta `claude:search` après `</title>`, puis publier tout `dist/` en mode replace sur la même page.

## 3. Technique

- PWA React 19, Vite 8, TypeScript 7, vite-plugin-pwa (mise à jour par bouton), react-router (HashRouter, `base: './'`).
- Données : Dexie (IndexedDB), local d'abord.
  - Toute écriture passe par `src/db/repo.ts`.
  - Les suppressions sont douces.
  - Synchro Supabase optionnelle : table JSON générique `records`, la dernière écriture gagne (`supabase/schema.sql`).
  - Sans `VITE_SUPABASE_URL` et `VITE_SUPABASE_KEY`, tout reste sur l'appareil.
- Autres briques : graphiques Recharts 3, icônes lucide-react, police Inter (normale et italique).
- Tests vitest avec fake-indexeddb, dans `tests/` : domaine, programme, synchro, timer, GPS, review.
- Organisation du code :
  - `src/domain` : calculs purs (timer, GPS, 1RM, statistiques).
  - `src/db` : base, bibliothèque, démo, muscles, illustrations.
  - `src/features/*` : écrans.
  - `src/analyses` : un fichier par graphique, ordre dans `index.ts`.
  - `src/ui` : composants partagés, `styles.css`, `BrandBar`, `ScrollRow`, `body/` (carte des muscles).
- Démo :
  - `src/db/demo.ts` est daté par rapport au jour courant ; `loadDemo.ts` est en `DEMO_VERSION = 5`.
  - Incrémenter cette version pour recharger la démo.
  - La démo remplace les données de l'appareil : ne jamais la charger sur le vrai téléphone.
  - Export JSON : `npm run demo`, qui écrit `demo/sunrise-demo.json`.

## 4. Navigation actuelle

- **3 onglets : Séance, Programme, Analyse.** En-tête de chaque onglet :
  - à gauche, le nom de l'onglet ;
  - à droite, l'état de synchro, le logo SUNRISE avec la date du jour en italique dessous, et le bouton Réglages.
- **Séance** : en haut, trois boutons (Séance libre, Timer, Course GPS). Ensuite viennent la séance du jour, la
  semaine en cours et les modèles de séance.
- **Programme** :
  - Sous-onglets Planning et Exercices. Le mot « cycle » remplace « mésocycle » partout.
  - Planning : cycles, modèles de cycle, semaines hors cycle, modèles de séance.
  - Exercices : bibliothèque avec recherche et filtres. La catégorie choisie reste dans l'adresse
    (`?cat=…`), et le retour depuis une fiche y ramène.
  - Fiche exercice : À propos (illustration, puis muscles sollicités), Historique, Progrès.
- **Analyse** : sous-onglets Graphiques et Historique. Ordre des graphiques :
  1. Qualités développées : toile, ou semaine par semaine.
  2. Volume par semaine.
  3. Progression des charges.
  4. Course.
  5. Records.
  6. Charge et 1RM.
  7. Allure.
- **Timer** : plus d'onglet ; il s'ouvre depuis Séance.
  - Fractionné modulable (rounds, cycles, repos) et chronomètre avec tours.
  - Une étape peut être « Fait ? » : le repos ne démarre qu'après validation.
- **Course GPS** (`/course`) :
  - Affiche distance, temps, allure instantanée et moyenne, tracé SVG et temps au km.
  - Enregistre la séance avec sa trace.
  - Le bilan affiche séries, durée, distance et allure moyenne.

## 5. Décisions prises (à respecter)

1. **Nom et charte** :
   - Nom Sunrise, charte « Signal » (kit dans `design/sunrise/`, tokens `--sr-*`, aucune couleur en dur).
   - Rouge Sunrise réservé aux actions et à la carte des muscles.
   - Boutons en pilule, rayons de 8, 16 et 24 px.
2. **Mode nuit** : réglage Auto, Clair ou Nuit dans Réglages, conforme à la charte.
3. **Plateforme** :
   - L'utilisateur a un iPhone et change souvent de téléphone : on reste sur une **PWA** synchronisée (Supabase), pas
     d'app native pour l'instant.
   - Une app native gratuite reste possible avec Capacitor : gratuit sur Android. Sur iPhone, il faut soit le compte
     développeur Apple à 99 $ par an, soit réinstaller l'app tous les 7 jours.
4. **Limite du GPS** :
   - En PWA sur iPhone, la position s'arrête quand l'écran se verrouille. L'écran est maintenu allumé (Wake Lock).
     Les trous sont reliés en ligne droite et signalés.
   - Un vrai suivi en arrière-plan demande Capacitor.
   - Le GPS est bloqué dans l'aperçu claude.ai : il faut le tester en localhost ou sur Netlify.
5. **Illustrations** :
   - **Un seul type : le dessin au trait** (choisi en review 6, parmi 3D, dessin et photo). Pas de 3D ni de photo.
   - 11 exercices illustrés, avec des images wger en CC BY-SA (surtout Everkinetic), en niveaux de gris, cadre
     480 × 360, sujet centré, début et fin du mouvement côte à côte.
   - Un exercice sans dessin libre reste sans image.
   - Écartés : les photos free-exercise-db (logo Bodybuilding.com), les images IA et les images avec filigrane.
6. **Crédits** : légende courte « Auteur, wger.de » sous l'image. Toutes les sources sont dans Réglages > Sources et
   crédits : wger, free-exercise-db (domaine public), react-body-highlighter (MIT), Inter (OFL).
7. **Muscles sollicités** :
   - Schéma face et dos (tracés react-body-highlighter), données free-exercise-db pour les 45 exercices de base.
   - Les muscles se modifient pour les exercices perso.
8. **Course** : chaque type de course est un exercice de la catégorie Course (endurance, sortie longue, seuil,
   fractionné, piste, côtes, trail, récup), plus le VTT dans Cardio.
9. **Modèles de cycle** :
   - « Enregistrer comme modèle » depuis un cycle ; « Utiliser ce modèle » ou « Nouveau cycle > Partir de ».
   - Les semaines d'un modèle sont datées de 2001, donc jamais visibles dans Séance.
10. **Données** : ne pas importer la démo sur le vrai téléphone. Rien à conserver d'avant le 04/01/2027.
11. **Règles produit** (cahier des charges d'origine) :
    - Ni RPE, ni poids de corps, ni sommeil, ni nutrition.
    - Repos défini à la création.
    - Prévu et réalisé côte à côte.
    - Usage à une main, hors ligne.
12. **Façon de travailler** :
    - Les reviews arrivent en fichiers « Review N bêta 0.x.txt » ; on les applique toutes, puis on republie l'aperçu.
    - L'utilisateur écrit en français.
    - Jamais de publication Netlify sans son accord.

## 6. Historique des reviews

- **Base** : Méso relancé en localhost, puis charte Sunrise appliquée.
- **Review 1** :
  - Onglets réorganisés, avec les sous-onglets Programme > Exercices et Analyse > Historique.
  - « Cycle » au lieu de « mésocycle ».
  - Exercices de base figés.
  - Nouveaux graphiques : toile, multi-courbes, volume par semaine.
  - Mode nuit.
- **Review 2** :
  - Onglet Timer (fractionné et chrono).
  - Fiche exercice.
  - Types de course.
  - Fausses données de démo.
- **Review 3** :
  - Logo SUNRISE et date en italique.
  - Étape « Fait ? » dans le timer.
  - Nouveau sélecteur d'exercice dans Analyse.
  - Carte des muscles.
  - Images wger.
  - Course GPS.
- **Review 4** :
  - En-tête commun.
  - Timer déplacé dans Séance.
  - Distance et allure dans le bilan.
  - Illustrations de même taille, crédits regroupés dans Réglages.
- **Review 5** :
  - Nom d'onglet à gauche, logo à droite.
  - Boutons d'action en haut de Séance.
  - Toile avant le volume.
  - Modèles de cycle.
  - Charte des illustrations (proposition).
- **Review 6** :
  - Flèches sur les rangées qui défilent.
  - Qualités semaine par semaine.
  - Retour vers la catégorie choisie.
  - Dessin au trait uniquement.

## 7. Pages publiées

- Bêta Sunrise : https://claude.ai/artifact/1ZLPk1ZAHc4zrAksv2gV9N
- Étude de faisabilité des ajouts : https://claude.ai/artifact/KTdqLWYUrr7kB79fAjbkBA
- Bibliothèque de médias : https://claude.ai/artifact/6UtC8RafncsHViFEn51rXX
- Charte des illustrations (proposition d'Annexe 5) : https://claude.ai/artifact/3fLjG8Ro8zH8ZFBp8ge1eu
- Faisabilité d'une bibliothèque maison (illustrations et muscles) : https://claude.ai/artifact/3pEptSKrxQF91o4warRgK4

## 8. Points ouverts

- **Essai d'illustrations sur 3 exercices** : proposé, en attente de l'accord de l'utilisateur.
- **Publication Netlify** pour tester le GPS sur l'iPhone : en attente de son accord.
- **Vraie Annexe 5** (charte des illustrations) : jamais reçue ; la charte actuelle est une proposition à confirmer.
- Pas encore vérifié : vrai téléphone, vrai projet Supabase.
- Exercices sans illustration : squat barre, soulevé de terre roumain, hip thrust, épaulé, mobilité, étirements,
  gainage, vélo, kick-boxing.
- Un point de `CLAUDE.md` est daté (« bleu `--series`, jaune = action ») : c'est la charte Sunrise qui fait foi.
