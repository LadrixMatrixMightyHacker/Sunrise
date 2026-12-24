import { formatMetric, formatValues, METRICS } from '../domain/metrics'
import { bestPerDay } from '../domain/stats'
import type { Exercise, MetricKey, SetLog } from '../domain/types'
import { NoData, TrendChart } from './charts'

/** Grandeur suivie pour un exercice : la charge s'il en a une, sinon distance, durée ou répétitions. */
export function mainMetric(exercise: Exercise, sets: SetLog[]): MetricKey | null {
  const order: MetricKey[] = ['load', 'distance', 'duration', 'reps']
  return order.find((k) => (exercise.metrics.includes(k) || k === 'reps') && sets.some((s) => s.done && (s.actual[k] ?? 0) > 0)) ?? null
}

/**
 * Graphique propre à un exercice dans Historique > Par exercice (review du 24/12) : la meilleure
 * série de chaque séance sur sa grandeur principale, de la première séance à la dernière.
 */
export function ExerciseProgress({ exercise, sets }: { exercise: Exercise; sets: SetLog[] }) {
  const metric = mainMetric(exercise, sets)
  if (!metric) return <NoData>Pas encore de valeur chiffrée pour cet exercice.</NoData>
  const points = bestPerDay(sets, (s) => s.actual[metric]).map((p) => ({ date: p.date, value: p.value, detail: formatValues(p.set.actual, exercise.distanceUnit) }))
  if (!points.length) return <NoData>Pas encore de valeur chiffrée pour cet exercice.</NoData>
  const label = METRICS[metric].label.toLowerCase()
  return (
    <>
      <p className="muted small">Meilleure {label === 'répétitions' ? 'série' : label} de chaque séance{points.length < 2 ? ' (une seule séance pour l’instant)' : ''}.</p>
      <TrendChart caption={`Progression : ${label}`} points={points} format={(v) => formatMetric(metric, v, exercise.distanceUnit)} />
    </>
  )
}
