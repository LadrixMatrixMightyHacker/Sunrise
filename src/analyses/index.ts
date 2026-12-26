import { loadAndOneRm } from './loadAndOneRm'
import { loadsCombined } from './loadsCombined'
import { paceTrend } from './paceTrend'
import { qualities } from './qualities'
import { records } from './records'
import { running } from './running'
import type { Analysis } from './types'
import { weeklyVolumeAnalysis } from './weeklyVolume'

/**
 * L'ordre de cette liste est l'ordre d'affichage. Pour ajouter une analyse, voir types.ts.
 * Général : toile, course, volume. Exercices : progression des charges, puis par exercice courbes et records.
 */
export const ANALYSES: Analysis[] = [qualities, running, weeklyVolumeAnalysis, loadsCombined, loadAndOneRm, paceTrend, records]
