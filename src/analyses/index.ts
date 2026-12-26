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
 * D'abord la progression (charges, course), puis la répartition ; par exercice : courbes, puis records.
 */
export const ANALYSES: Analysis[] = [loadsCombined, running, qualities, weeklyVolumeAnalysis, loadAndOneRm, paceTrend, records]
