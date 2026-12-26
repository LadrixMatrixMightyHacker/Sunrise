import type { Category, DistanceUnit, Exercise, IntervalTimer, MetricKey, Settings } from '../domain/types'
import { DEFAULT_FORMULA } from '../domain/oneRm'

/**
 * Bibliothèque Sunrise, figée : catégories et exercices ne se modifient pas dans l'application.
 *
 * Mettre à jour la bibliothèque : modifier les listes ci-dessous (ajouter, renommer, retirer une ligne),
 * puis augmenter LIBRARY_VERSION et mettre LIBRARY_DATE au jour de la mise à jour. Au lancement suivant,
 * chaque appareil réécrit la bibliothèque (`refreshLibrary` dans db.ts) ; une ligne retirée d'ici est
 * supprimée, mais l'historique qui l'utilise reste lisible. Identifiants fixes : ne jamais en réutiliser un.
 */
export const LIBRARY_VERSION = 6
const LIBRARY_DATE = Date.UTC(2026, 11, 26)
const settingsBase = { updatedAt: Date.UTC(2020, 0, 1), deleted: 0 as const, dirty: 1 as const }
const base = { updatedAt: LIBRARY_DATE, deleted: 0 as const, dirty: 1 as const, builtin: 1 as const, locked: 1 as const }

const cat = (id: string, name: string, icon: string, color: string, metrics: MetricKey[], order: number, distanceUnit: DistanceUnit = 'm'): Category => ({
  ...base, id: `cat-${id}`, name, icon, color, metrics, order, distanceUnit,
})

export const seedCategories: Category[] = [
  cat('force', 'Force', 'dumbbell', 'blue', ['reps', 'load'], 0),
  cat('course', 'Course', 'footprints', 'green', ['duration', 'distance', 'pace'], 1, 'km'),
  cat('cardio', 'Cardio', 'heart-pulse', 'teal', ['duration', 'distance'], 2),
  cat('kick', 'Kick-boxing', 'fist', 'red', ['duration'], 3),
  cat('conditionnement', 'Conditionnement', 'flame', 'orange', ['reps', 'duration'], 4),
  cat('mobilite', 'Mobilité', 'person', 'violet', ['reps', 'duration'], 5),
  cat('etirements', 'Étirements', 'stretch', 'pink', ['duration'], 6),
]

type Row = [id: string, name: string, icon?: string, metrics?: MetricKey[], unit?: DistanceUnit]
const library: Record<string, Row[]> = {
  force: [
    ['squat', 'Squat barre'],
    ['squat-avant', 'Squat avant'],
    ['bench', 'Développé couché'],
    ['incline', 'Développé incliné haltères'],
    ['deadlift', 'Soulevé de terre'],
    ['rdl', 'Soulevé de terre roumain'],
    ['press', 'Développé militaire'],
    ['row', 'Rowing barre'],
    ['pullup', 'Tractions (charge = lest)', 'arrow-up'],
    ['dips', 'Dips (charge = lest)', 'arrow-up'],
    ['hip-thrust', 'Hip thrust'],
    ['lunge', 'Fentes'],
    ['curl', 'Curl biceps', 'biceps'],
    ['clean', 'Épaulé', 'zap'],
    // Ajouts du 26/12, avec une animation pour chacun (scripts/animations.mjs).
    ['incline-barre', 'Développé incliné barre'],
    ['bench-halteres', 'Développé couché haltères'],
    ['chest-press', 'Développé assis à la machine'],
    ['ecarte', 'Écarté couché haltères'],
    ['ecarte-poulie', 'Écarté à la poulie'],
    ['pompes', 'Pompes', 'arrow-up', ['reps']],
    ['press-halteres', 'Développé épaules haltères'],
    ['laterales', 'Élévations latérales'],
    ['oiseau', 'Élévations arrière (oiseau)'],
    ['face-pull', 'Face pull'],
    ['shrug', 'Shrugs barre'],
    ['tirage-vertical', 'Tirage vertical'],
    ['tirage-horizontal', 'Tirage horizontal'],
    ['row-halteres', 'Rowing haltères'],
    ['row-inverse', 'Rowing inversé', 'arrow-up', ['reps']],
    ['chinup', 'Tractions supination (charge = lest)', 'arrow-up'],
    ['curl-marteau', 'Curl marteau', 'biceps'],
    ['triceps-poulie', 'Extension triceps à la poulie'],
    ['barre-front', 'Barre au front'],
    ['presse', 'Presse à cuisses'],
    ['goblet', 'Goblet squat'],
    ['bulgare', 'Squat bulgare'],
    ['step-up', 'Montées sur banc'],
    ['leg-extension', 'Leg extension'],
    ['leg-curl', 'Leg curl assis'],
    ['mollets', 'Extensions mollets debout'],
    ['sumo', 'Soulevé de terre sumo'],
    ['trap-bar', 'Soulevé de terre trap bar'],
    ['good-morning', 'Good morning'],
    ['lombaires', 'Extensions lombaires'],
    ['clean-press', 'Épaulé-développé', 'zap'],
    ['thruster', 'Thruster', 'zap'],
  ],
  // Chaque type de course est un exercice : il se filtre dans Exercices et se compare dans Analyse.
  course: [
    ['endurance', 'Endurance fondamentale'],
    ['sortie-longue', 'Sortie longue', 'route'],
    ['tempo', 'Course au seuil', 'gauge'],
    ['fractionne', 'Fractionné', 'timer'],
    ['vma', 'Fractionné sur piste', 'timer', ['duration', 'distance', 'pace'], 'm'],
    ['cotes', 'Sprints en côte', 'mountain', ['duration', 'distance'], 'm'],
    ['trail', 'Trail', 'mountain'],
    ['recup', 'Footing de récupération', 'heart-pulse'],
  ],
  cardio: [
    ['rameur', 'Rameur', 'waves'],
    ['velo', 'Vélo', 'bike', ['duration', 'distance'], 'km'],
    ['vtt', 'VTT', 'bike', ['duration', 'distance'], 'km'],
    ['corde', 'Corde à sauter', 'repeat', ['duration']],
    ['skierg', 'SkiErg', 'waves'],
    ['elliptique', 'Vélo elliptique', 'repeat'],
  ],
  kick: [
    ['sac', 'Rounds au sac'],
    ['paos', 'Travail aux paos', 'target'],
    ['shadow', 'Shadow-boxing', 'person'],
    ['technique', 'Technique à deux', 'shield'],
    ['sparring', 'Sparring', 'swords'],
  ],
  conditionnement: [
    ['burpees', 'Burpees'],
    ['swing', 'Kettlebell swing', 'weight', ['reps', 'load']],
    ['farmer', 'Marche du fermier', 'weight', ['load', 'distance', 'duration']],
    ['gainage', 'Gainage', 'timer', ['duration']],
    ['box-jump', 'Box jumps', 'zap', ['reps']],
    ['medball', 'Lancers de médecine-ball', 'target', ['reps', 'load']],
    ['mountain-climber', 'Mountain climbers'],
    ['squat-saute', 'Squats sautés', 'zap', ['reps']],
    ['battle-ropes', 'Cordes ondulatoires', 'waves', ['duration']],
    ['pneu', 'Retournement de pneu', 'weight', ['reps', 'load']],
    ['crunch', 'Crunchs', 'flame', ['reps']],
    ['releve-jambes', 'Relevés de jambes suspendu', 'arrow-up', ['reps']],
    ['russian-twist', 'Russian twist', 'repeat', ['reps', 'load']],
    ['roue-abdos', 'Roue abdominale', 'target', ['reps']],
  ],
  mobilite: [
    ['hanches', 'Mobilité des hanches'],
    ['epaules', 'Mobilité des épaules'],
    ['chevilles', 'Mobilité des chevilles'],
    ['thoracique', 'Rotation thoracique'],
  ],
  etirements: [
    ['ischios', 'Ischio-jambiers'],
    ['psoas', 'Psoas et quadriceps'],
    ['adducteurs', 'Adducteurs'],
    ['pectoraux', 'Pectoraux et épaules'],
    ['mollets-mur', 'Mollets au mur'],
    ['fessiers', 'Fessiers'],
    ['flancs', 'Flancs'],
    ['chien-haut', 'Chien tête en haut'],
  ],
}

export const seedExercises: Exercise[] = seedCategories.flatMap((c) =>
  library[c.id.slice(4)]!.map(([id, name, icon, metrics, unit]) => ({
    ...base,
    id: `ex-${id}`,
    name,
    categoryId: c.id,
    icon: icon ?? c.icon,
    image: null,
    metrics: metrics ?? c.metrics,
    distanceUnit: unit ?? c.distanceUnit,
  })),
)

export const SETTINGS_ID = 'settings'
export const defaultSettings: Settings = { ...settingsBase, id: SETTINGS_ID, formula: DEFAULT_FORMULA, restSound: true }
/**
 * Plus aucun timer livré avec Sunrise (review du 18/12) : l'utilisateur crée ses timers et ses propres
 * modèles. La liste vide retire, au prochain lancement, les anciens modèles des appareils.
 */
export const seedTimers: IntervalTimer[] = []
