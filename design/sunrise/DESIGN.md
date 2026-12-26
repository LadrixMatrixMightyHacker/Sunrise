# Sunrise · identité visuelle (charte « Signal »)

Ce dossier est la source de vérité de l'identité de Sunrise, l'appli de suivi
et de programmation sportive. Toute l'interface s'appuie sur ces tokens :
aucune couleur codée en dur dans les composants.

## Fichiers

| Dossier | Contenu |
|---|---|
| `tokens/sunrise-tokens.json` | Tokens au format Design Tokens (W3C) : couleurs clair/sombre, rayons, police, avec l'usage de chaque rôle |
| `tokens/sunrise-tokens.css` | Variables CSS `--sr-*`. Clair par défaut, sombre automatique (`prefers-color-scheme`), forçable avec `data-theme="light"` ou `"dark"` sur `<html>` |
| `tokens/sunrise-tailwind.css` | Branchement Tailwind v4 (`bg-primary`, `text-text-muted`, `border-border`…) |
| `logos/` | Symbole (clair, sombre, monochrome `currentColor`), version épaisse pour ≤ 32 px, logo horizontal avec le mot SUNRISE vectorisé |
| `icones/` | Icône d'appli claire et sombre : SVG + PNG 1024, 512, 192, 180 |
| `loader/` | Loader SVG animé (CSS, respecte `prefers-reduced-motion`) + 6 images clés par thème |
| `sunrise-signal-planche.png` | Planche de référence visuelle |

## Couleurs

| Rôle (token) | Clair | Sombre | Usage |
|---|---|---|---|
| `background` | `#F5F5F4` | `#0E0E0F` | Fond d'écran |
| `surface` | `#FFFFFF` | `#18181A` | Cartes, feuilles, modales, champs |
| `surface-muted` | `#EDEDEB` | `#222225` | Zones en retrait, skeletons, piste des barres |
| `border` | `#DEDEDC` | `#2A2A2D` | Bordures, séparateurs |
| `text` | `#141414` | `#F4F4F2` | Texte principal, titres, chiffres clés |
| `text-muted` | `#555555` | `#A6A6A6` | Légendes, unités, labels, dates |
| `primary` | `#E1261C` | `#FF4D3D` | Rouge signal : bouton principal, onglet actif, record, astre du logo |
| `primary-hover` | `#C62119` | `#FF695C` | Survol / appui du bouton principal |
| `on-primary` | `#FFFFFF` | `#0E0E0F` | Texte et icônes sur le rouge |
| `primary-text` | `#DA251B` | `#FF4D3D` | Texte écrit en rouge (liens, valeur mise en avant) |
| `accent` | `#3A3D42` | `#B8BCC4` | Graphite : progression, données secondaires, boutons secondaires |
| `success` | `#1C8046` | `#3DD68C` | Objectif atteint, séance validée |
| `warning` | `#AD5B00` | `#FFB23F` | Charge élevée, repos insuffisant |
| `danger` | `#B3123A` | `#FF7A9A` | Erreurs, suppression |

Tous les textes atteignent au moins 4,5:1 (WCAG 2.2 AA) sur `background` et `surface`.

## Règles

1. **Une seule couleur forte.** Le rouge est rare : une action primaire par écran,
   les records, l'élément actif. Le reste vit en gris et en graphite.
2. **Rouge et texte.** `primary` (4,3:1 en clair) sert aux formes, boutons et icônes.
   Pour écrire en rouge, utiliser `primary-text`.
3. **Erreur ≠ marque.** `danger` s'affiche toujours avec une icône et un message,
   pour ne pas se confondre avec le rouge de marque.
4. **Données.** Série principale en `primary`, comparaison en `accent`,
   objectif en `text-muted` pointillé. Chiffres en `tabular-nums`.
5. **Forme.** Rayons 8 / 16 / 24 px. Une action est une pilule, un choix (puce, sélecteur) un rectangle
   arrondi. Contours en filet discret, pas de dégradé ni d'ombre forte. Espacements multiples de 4 px.
6. **Typo.** Inter : titres et chiffres SemiBold (600), texte Regular / Medium. Ni italique ni capitales.
7. **Logo.** Ne pas recolorer hors palette, ne pas déformer. En dessous de 32 px,
   utiliser `sunrise-symbole-epais-*`. Le loader remplace les spinners génériques.
8. **Thèmes.** Toujours vérifier un écran dans les deux thèmes.

---

## Prompt à coller dans Claude Code

> Copie d'abord ce dossier dans ton dépôt, par exemple sous `design/sunrise/`,
> puis colle ce texte dans Claude Code depuis la racine du projet.

```
Applique l'identité visuelle Sunrise à cette application.

La source de vérité est le dossier design/sunrise/ : lis d'abord
design/sunrise/DESIGN.md, puis les tokens dans design/sunrise/tokens/.

1. Explore le projet : framework, système de style (CSS, Tailwind, CSS-in-JS,
   React Native, Flutter…), thème existant, et toutes les couleurs codées en dur.
2. Propose-moi un plan court avant de modifier quoi que ce soit :
   où brancher les tokens, quels fichiers changent, comment gérer clair/sombre.
3. Branche les tokens dans le système de style du projet (variables CSS,
   config Tailwind, objet de thème…), clair et sombre, en gardant les noms de rôle
   (background, surface, text, primary, accent…). Si la plateforme n'utilise pas
   de CSS, convertis sunrise-tokens.json dans son format.
4. Remplace chaque couleur codée en dur par le token dont le rôle correspond,
   en suivant les règles d'usage du DESIGN.md (un seul rouge fort par écran,
   primary-text pour le texte rouge, danger toujours avec icône).
5. Remplace le logo, l'icône d'appli (manifest, favicon, icônes iOS/Android)
   et le spinner de chargement par les fichiers de design/sunrise/.
6. Vérifie les contrastes WCAG AA dans les deux thèmes, lance les tests et le
   lint, puis résume ce qui a changé et ce qui reste à faire.
```
