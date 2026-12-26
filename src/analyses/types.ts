import type { ComponentType } from 'react'
import type { Exercise, SetLog, Settings } from '../domain/types'
import type { Library } from '../ui/data'

interface Common {
  /** Séries réalisées de la période choisie. */
  sets: SetLog[]
  /** Séries de la période précédente de même durée (absent pour « Tout »), pour comparer. */
  previous?: SetLog[]
  settings: Settings
  library: Library
}
export type ExerciseAnalysisProps = Common & { exercise: Exercise }
export type GlobalAnalysisProps = Common

/**
 * Une analyse = un fichier qui exporte l'un de ces deux objets, ajouté à la liste de index.ts.
 * - scope « exercise » : reçoit les séries d'un exercice ; `applies` dit si elle a un sens pour lui.
 * - scope « global » : reçoit toutes les séries ; `tab` dit dans quel sous-onglet d'Analyse elle s'affiche.
 */
export type Analysis =
  | { id: string; title: string; scope: 'exercise'; applies: (e: Exercise) => boolean; Component: ComponentType<ExerciseAnalysisProps> }
  | { id: string; title: string; scope: 'global'; tab: 'general' | 'exercices'; Component: ComponentType<GlobalAnalysisProps> }