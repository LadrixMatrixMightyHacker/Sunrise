import { formatNumber } from '../domain/metrics'
import { FORMULAS } from '../domain/oneRm'
import { bestPerDay, setOneRm } from '../domain/stats'
import { MultiTrend, NoData, type Series } from './charts'
import type { Analysis } from './types'

/** Charge maximale et 1RM estimé sur le même graphique : l'écart montre la marge de progression. */
export const loadAndOneRm: Analysis = {
  id: 'charge-1rm',
  title: 'Charge et 1RM estimé',
  scope: 'exercise',
  applies: (e) => e.metrics.includes('load'),
  Component: ({ sets, exercise, settings }) => {
    const round = (v: number) => Math.round(v * 10) / 10
    const series: Series[] = [
      { key: 'load', label: 'Charge max', color: 'var(--sr-primary)', points: bestPerDay(sets, (s) => s.actual.load).map((p) => ({ date: p.date, value: p.value })) },
    ]
    if (exercise.metrics.includes('reps'))
      series.push({ key: '1rm', label: '1RM estimé', color: 'var(--sr-accent)', dash: '6 4', points: bestPerDay(sets, setOneRm(settings.formula)).map((p) => ({ date: p.date, value: round(p.value) })) })
    const shown = series.filter((s) => s.points.length)
    if (!shown.length) return <NoData>Aucune série avec charge sur cette période.</NoData>
    const formula = FORMULAS.find((f) => f.id === settings.formula) ?? FORMULAS[0]!
    return <>
      <p className="muted small">Par séance, en kg : charge la plus lourde{shown.some((s) => s.key === '1rm') ? ` et 1RM estimé sur tes séances test (${formula.name}, séries de 1 à 12 reps)` : ''}.{exercise.metrics.includes('reps') && !shown.some((s) => s.key === '1rm') ? ' Pas encore de 1RM : fais une séance test avec cet exercice pour l’estimer.' : ''}</p>
      <MultiTrend caption={`${exercise.name} : charge maximale et 1RM estimé par séance`} series={shown} format={(v) => formatNumber(v, 1)} />
    </>
  },
}
