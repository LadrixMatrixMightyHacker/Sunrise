import { METRIC_KEYS } from './metrics'
import type { Exercise, MetricKey, PlannedItem, SetLog, Values } from './types'

/** Champs à remplir pendant la séance : ceux prescrits et ceux applicables à l'exercice. */
export function entryMetrics(item: PlannedItem, exercise: Exercise | undefined): MetricKey[] {
  return METRIC_KEYS.filter((k) => item.fields.includes(k) || exercise?.metrics.includes(k))
}

/** distance, durée et allure sont liées : deux valeurs connues donnent la troisième. */
function deriveThird(v: Values, allowed: MetricKey[]): void {
  const { distance, duration, pace } = v
  if (allowed.includes('pace') && pace === undefined && distance && duration) v.pace = Math.round((duration * 1000) / distance)
  else if (allowed.includes('duration') && duration === undefined && distance && pace) v.duration = Math.round((pace * distance) / 1000)
  else if (allowed.includes('distance') && distance === undefined && duration && pace) v.distance = Math.round((duration * 1000) / pace)
}

/**
 * Valeurs enregistrées quand on valide une série d'un seul geste.
 * Priorité : chiffres saisis, puis prévu, puis (reps et charge seulement) série précédente.
 */
export function resolveActual(typed: Values, target: Values, previous: Values | undefined, metrics: MetricKey[]): Values {
  const out: Values = {}
  for (const k of metrics) if (typed[k] !== undefined) out[k] = typed[k]
  for (const k of ['reps', 'load'] as const) {
    if (!metrics.includes(k) || out[k] !== undefined) continue
    const fallback = target[k] ?? previous?.[k]
    if (fallback !== undefined) out[k] = fallback
  }
  deriveThird(out, metrics)
  for (const k of ['distance', 'duration', 'pace'] as const) {
    if (!metrics.includes(k) || out[k] !== undefined || target[k] === undefined) continue
    out[k] = target[k]
    deriveThird(out, metrics)
  }
  return out
}

/** Corrige une valeur. Sur une série déjà validée, garde distance, durée et allure cohérentes. */
export function editActual(actual: Values, key: MetricKey, value: number | undefined, done: boolean): Values {
  const next: Values = { ...actual }
  if (value === undefined) delete next[key]
  else next[key] = value
  if (done && value && next.distance && next.duration && next.pace) {
    if (key === 'pace') next.duration = Math.round((value * next.distance) / 1000)
    else if (key === 'distance' || key === 'duration') next.pace = Math.round((next.duration * 1000) / next.distance)
  }
  return next
}

/** Dernière série de référence dans le même exercice, pour proposer reps et charge. */
export function previousValues(sets: SetLog[], current: SetLog): Values | undefined {
  const before = sets.filter((s) => s.itemId === current.itemId && s.index < current.index && s.done)
  return before.sort((a, b) => b.index - a.index)[0]?.actual
}