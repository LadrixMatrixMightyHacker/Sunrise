import { formatNumber } from './metrics'
import { addDays, capitalize, fmtMonth, fmtWeek, isoDate, mondayOf, parseDate } from './dates'
import type { WeighIn, WeightRange } from './types'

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

/* ---------- Fourchettes par semaine et par mois ---------- */

export type Scope = WeightRange['scope']
type Span = Pick<WeightRange, 'scope' | 'start'>

/** Premier jour de la semaine ou du mois qui contient `date`. */
export const startOf = (scope: Scope, date: string) => (scope === 'week' ? mondayOf(date) : `${date.slice(0, 7)}-01`)
/** Même période, décalée de `n` semaines ou mois. */
export function shiftStart({ scope, start }: Span, n: number): string {
  if (scope === 'week') return addDays(start, 7 * n)
  const d = parseDate(start)
  return isoDate(new Date(d.getFullYear(), d.getMonth() + n, 1))
}
/** Dernier jour compris. */
export const endOf = (span: Span) => addDays(shiftStart(span, 1), -1)
export const spanLabel = (span: Span) => (span.scope === 'week' ? fmtWeek(span.start) : capitalize(fmtMonth(span.start)))
export const formatRange = (r: Pick<WeightRange, 'min' | 'max'>) => (r.min === r.max ? formatWeight(r.min) : `${formatNumber(r.min, 1)} à ${formatWeight(r.max)}`)
export const validRange = (min: number | undefined, max: number | undefined) => validWeight(min) && validWeight(max) && min <= max

/** Dernière pesée de la période face à la fourchette : 0 = dedans, sinon l'écart signé à la borne la plus proche. */
export function rangeStatus(rows: WeighIn[], range: WeightRange): { last: WeighIn; gap: number } | null {
  const end = endOf(range)
  const last = byDate(rows.filter((r) => r.date >= range.start && r.date <= end)).at(-1)
  if (!last) return null
  const gap = last.weight > range.max ? last.weight - range.max : last.weight < range.min ? last.weight - range.min : 0
  return { last, gap: Math.round(gap * 10) / 10 }
}
