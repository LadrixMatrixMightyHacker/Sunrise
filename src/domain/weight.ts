import { formatNumber } from './metrics'
import type { WeighIn } from './types'

/** Bornes de saisie, en kg : arrête les fautes de frappe (« 7,5 » ou « 755 »). */
export const WEIGHT_MIN = 20
export const WEIGHT_MAX = 400
export const validWeight = (kg: number | undefined): kg is number => kg !== undefined && kg >= WEIGHT_MIN && kg <= WEIGHT_MAX

export const formatWeight = (kg: number) => `${formatNumber(kg, 1)} kg`
/** Écart signé : « +0,8 kg », « −1,2 kg ». */
export const formatGap = (kg: number) => {
  const rounded = Math.round(kg * 10) / 10
  return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${formatWeight(Math.abs(rounded))}`
}

export const byDate = (rows: WeighIn[]) => rows.toSorted((a, b) => a.date.localeCompare(b.date))

/**
 * Où en est l'objectif : écart restant depuis la dernière pesée, et s'il est atteint.
 * Le sens (perdre ou prendre) vient de la première pesée connue.
 */
export function goalProgress(rows: WeighIn[], goal: number): { left: number; reached: boolean } | null {
  const sorted = byDate(rows)
  const first = sorted[0]
  const last = sorted.at(-1)
  if (!first || !last) return null
  const left = Math.round((goal - last.weight) * 10) / 10
  return { left, reached: left === 0 || (first.weight > goal ? left > 0 : first.weight < goal && left < 0) }
}
