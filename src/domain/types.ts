/** Grandeurs mesurables d'une série. Unités stockées : kg, secondes, mètres, secondes par km. */
export type MetricKey = 'reps' | 'load' | 'duration' | 'distance' | 'pace'

/** Champs que l'on peut prescrire à la création. */
export type FieldKey = 'sets' | MetricKey | 'rest'

export type Values = Partial<Record<MetricKey, number>>

/** Champs communs à tout enregistrement synchronisable. */
export interface SyncBase {
  id: string
  /** Horodatage client en ms : la version la plus récente gagne. */
  updatedAt: number
  deleted: 0 | 1
  /** 1 tant que l'enregistrement n'est pas envoyé au serveur (jamais synchronisé). */
  dirty: 0 | 1
}

export interface Category extends SyncBase {
  name: string
  icon: string
  color: string
  /** Champs proposés par défaut aux exercices de la catégorie. */
  metrics: MetricKey[]
  distanceUnit: DistanceUnit
  order: number
  /** 1 = fourni par la bibliothèque Sunrise : figé, mis à jour avec l'application. */
  builtin?: 0 | 1
  /** 1 = figé : nom, catégorie, champs et icône ne se modifient plus. */
  locked?: 0 | 1
}

export type DistanceUnit = 'm' | 'km'

export interface Exercise extends SyncBase {
  name: string
  categoryId: string
  icon: string
  /** Photo réduite, en data URL, pour rester disponible hors ligne. */
  image: string | null
  metrics: MetricKey[]
  /** Unité d'affichage ; le stockage est toujours en mètres. */
  distanceUnit: DistanceUnit
  /** Ancien champ, plus affiché ni modifiable (review du 26/12) : gardé pour ne pas perdre les données déjà saisies. */
  muscles?: { primary: string[]; secondary: string[] }
  /** 1 = fourni par la bibliothèque Sunrise : figé, mis à jour avec l'application. */
  builtin?: 0 | 1
  /** 1 = figé : nom, catégorie, champs et icône ne se modifient plus. */
  locked?: 0 | 1
}

export interface Mesocycle extends SyncBase {
  name: string
  goal: string
  /** Modèle de cycle : ses semaines sont datées de 2001 (voir `TEMPLATE_MONDAY`) et n'apparaissent dans aucun planning. */
  template?: boolean
}

export interface Week extends SyncBase {
  mesocycleId: string | null
  name: string
  /** Lundi de la semaine, AAAA-MM-JJ. */
  startDate: string
  /** Semaine de décharge, insérée dans un cycle (review du 24/12). */
  deload?: boolean
}

export interface PlannedSet {
  id: string
  target: Values
}

export interface PlannedItem {
  id: string
  exerciseId: string
  fields: FieldKey[]
  /** Repos après chaque série, en secondes. Défini uniquement à la création. */
  rest: number | null
  note: string
  sets: PlannedSet[]
}

/** Séance prévue. Sans semaine (weekId null), c'est un modèle. */
export interface PlannedSession extends SyncBase {
  weekId: string | null
  name: string
  /** 0 = lundi … 6 = dimanche. */
  day: number
  order: number
  note: string
  items: PlannedItem[]
  /** Séance test : ses séries comptent comme « Max testé ». */
  test?: boolean
  /** Séance de décharge : allégée, pour récupérer. */
  deload?: boolean
}

/** Séance réalisée : `items` est une copie figée du prévu au moment du démarrage. */
export interface SessionLog extends SyncBase {
  plannedSessionId: string | null
  name: string
  date: string
  startedAt: number
  finishedAt: number | null
  items: PlannedItem[]
  /** Course enregistrée au GPS : [latitude, longitude, horodatage ms]. */
  track?: [number, number, number][]
  /** Séance test : sert à mesurer ses maxs (review du 24/12). */
  test?: boolean
}

export interface SetLog extends SyncBase {
  sessionLogId: string
  itemId: string
  exerciseId: string
  index: number
  date: string
  target: Values
  actual: Values
  done: boolean
  doneAt: number | null
  /** Série ajoutée pendant la séance, hors programme. */
  extra: boolean
  /** Série d'une séance test : sa charge compte comme « Max testé ». */
  test?: boolean
}

export interface Settings extends SyncBase {
  formula: string
  restSound: boolean
  /** Timer : bips même écran verrouillé (bande-son continue, qui met la musique en pause). */
  lockSound?: boolean
  /** Écran toujours allumé tant que l'appli est ouverte (oui par défaut). */
  keepAwake?: boolean
  /** Objectif final de poids de corps, en kg (Analyse > Poids) ; null ou absent = pas d'objectif. */
  weightGoal?: number | null
  /** Calcul de la complétion des séances (Analyse > Suivi), voir `COMPLETIONS` ; absent = « volume ». */
  completion?: string
}

/** Pesée : une par jour, l'identifiant vient de la date (voir `saveWeighIn`). */
export interface WeighIn extends SyncBase {
  /** AAAA-MM-JJ. */
  date: string
  /** Poids de corps, en kg. */
  weight: number
}

/** Une étape d'effort d'un timer fractionné (ex. « Sac » 3 min). */
export interface TimerStep {
  id: string
  name: string
  seconds: number
  /** Sans durée : le timer attend qu'on touche « Fait » avant de passer au repos. */
  manual?: boolean
  /** Repos après cet exercice, en secondes, à la place du repos par défaut ; 0 = pas de repos. */
  rest?: number
  /** Exercice de la bibliothèque (Programme > Exercices) ; `name` en garde le nom. */
  exerciseId?: string
}

/**
 * Timer fractionné enregistré. Un round = les étapes dans l'ordre, séparées par `rest` ;
 * un cycle = `rounds` rounds séparés par `roundRest` ; le timer = `cycles` cycles séparés par `cycleRest`.
 */
export interface IntervalTimer extends SyncBase {
  name: string
  prepare: number
  steps: TimerStep[]
  rest: number
  rounds: number
  roundRest: number
  cycles: number
  cycleRest: number
  cooldown: number
  /** 1 = ancien modèle livré avec Sunrise (retirés depuis la review du 18/12). */
  builtin?: 0 | 1
  /** 1 = modèle créé par l'utilisateur : point de départ pour de nouveaux timers. */
  model?: 0 | 1
}

/** Fourchette de poids visée pour une semaine ou un mois : une seule par période (voir `saveWeightRange`). */
export interface WeightRange extends SyncBase {
  scope: 'week' | 'month'
  /** Lundi de la semaine, ou premier jour du mois, AAAA-MM-JJ. */
  start: string
  /** Bornes en kg, comprises. */
  min: number
  max: number
}

export interface Tables {
  categories: Category
  exercises: Exercise
  mesocycles: Mesocycle
  weeks: Week
  plannedSessions: PlannedSession
  sessionLogs: SessionLog
  setLogs: SetLog
  settings: Settings
  timers: IntervalTimer
  weighIns: WeighIn
  weightRanges: WeightRange
}
export type Kind = keyof Tables
export const KINDS: Kind[] = [
  'categories',
  'exercises',
  'mesocycles',
  'weeks',
  'plannedSessions',
  'sessionLogs',
  'setLogs',
  'settings',
  'timers',
  'weighIns',
  'weightRanges',
]
