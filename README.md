# Sunrise (anciennement Méso)

PWA de programmation et de suivi sportif : React, Vite, TypeScript, Dexie (IndexedDB), Supabase, Recharts.
L'application écrit toujours en local d'abord. Elle est complète sans compte ni serveur ; Supabase ne sert qu'à
retrouver les mêmes données sur plusieurs appareils.

## Lancer sur l'ordinateur

Node.js 22 ou plus est nécessaire. Dans le dossier du projet :

```powershell
npm.cmd install
npm.cmd run dev
```

Ouvre ensuite http://localhost:5173. Autres commandes : `npm.cmd test` (tests), `npm.cmd run build` (version de
production dans `dist/`), `npm.cmd run preview` (tester cette version, hors ligne compris).

> `npm.cmd` plutôt que `npm` : sous PowerShell, `npm` seul peut être bloqué par la politique d'exécution de Windows.

## Synchroniser plusieurs appareils (optionnel)

À faire avant le déploiement, car les deux clés sont intégrées à la construction.

1. Crée un projet gratuit sur https://supabase.com.
2. Dans **SQL Editor**, colle le contenu de `supabase/schema.sql` et exécute-le.
3. Copie `.env.example` sous le nom `.env.local` et remplis l'adresse du projet et la clé **publishable**
   (ou « anon »). Jamais la clé « secret » ou « service_role ».
4. Reconstruis et déploie (section suivante).
5. Dans Supabase, **Authentication > URL Configuration**, mets l'adresse de ton site déployé dans **Site URL** :
   le lien de confirmation reçu par e-mail en dépend.
6. Dans l'application, **Réglages > Synchronisation > Créer un compte**, puis connecte-toi sur chaque appareil.
   Au premier appareil, choisis une **phrase secrète** : tout est chiffré avec elle avant l'envoi (PBKDF2 600 000
   tours, AES-GCM, `src/sync/crypto.ts`), Supabase ne voit que des blocs illisibles. Les appareils suivants la
   demandent. Elle ne peut pas être récupérée ; « Phrase oubliée » renvoie les données de l'appareil avec une
   nouvelle phrase.
7. Ton compte créé, désactive les nouvelles inscriptions dans Supabase (**Authentication**, réglages de connexion).

Un projet Supabase gratuit peut être mis en pause après une période d'inactivité. L'application continue alors de
fonctionner en local et se resynchronise une fois le projet réactivé.

## Déployer et installer sur le téléphone

L'installation et le hors-ligne exigent une adresse en HTTPS. Le plus simple, sans Git :

1. `npm.cmd run build`
2. Dépose le dossier `dist` sur https://app.netlify.com/drop, puis clique sur **Claim this site** et connecte-toi
   (sinon le site expire au bout d'une heure). Netlify le rend d'abord privé : clique sur **Make public**, sans quoi
   l'installation et le hors-ligne peuvent échouer.
3. Ouvre l'adresse obtenue sur le téléphone :
   - **iPhone** : dans Safari, Partager > Sur l'écran d'accueil.
   - **Android** : dans Chrome, menu ⋮ > Ajouter à l'écran d'accueil (ou Installer l'application).
4. Lance l'application **depuis l'icône**, une première fois avec du réseau. Elle marche ensuite sans connexion.

Sur iPhone, l'application installée et l'onglet Safari ont des données séparées : installe d'abord, saisis ensuite.

Pour publier une nouvelle version : `npm.cmd run build`, puis envoie `dist` comme nouvelle version **du même projet** Netlify
(**Upload a new version**).
L'application propose alors « Mettre à jour », jamais pendant une séance. Garde la même adresse : les données locales
y sont attachées.

## Modèle de données

`mesocycles` > `weeks` > `plannedSessions` (exercices et séries prévus à l'intérieur ; sans semaine = modèle).
Démarrer une séance crée un `sessionLogs` avec une copie figée du prévu, et un `setLogs` par série
(`target` = prévu, `actual` = réalisé, `done`). Unités stockées : kg, secondes, mètres, secondes par km.

`weighIns` garde une pesée par jour ; `weightRanges` une fourchette par semaine ou par mois ; l'objectif
final est dans `settings`.

Synchronisation : chaque élément porte un horodatage, la version la plus récente gagne, élément par élément. Les
suppressions sont des marqueurs, pour se propager. Côté serveur, une seule table générique `records`, protégée par
utilisateur (RLS) : ajouter un champ ou un sport ne demande aucune migration.

## Étendre

- **Un sport** : dans l'application, Exercices > Catégories > Nouvelle catégorie. Aucun code.
- **Une analyse** : un fichier dans `src/analyses/` qui exporte un objet `Analysis`, ajouté à la liste de
  `src/analyses/index.ts`. `paceTrend.tsx` est un bon point de départ.
- **Une formule de 1RM** : une entrée dans `src/domain/oneRm.ts`.
- **Une grandeur mesurée** (watts, calories…) : `MetricKey` dans `src/domain/types.ts` et `METRICS` dans
  `src/domain/metrics.ts` ; les cas d'affichage manquants sont signalés par TypeScript.
- **Un autre serveur** : implémenter les deux méthodes de `Remote` dans `src/sync/engine.ts`.