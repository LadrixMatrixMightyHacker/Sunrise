import { formatTime, formatValues } from '../domain/metrics'
import { bestPerDay } from '../domain/stats'
import { NoData, TrendChart } from './charts'
import type { Analysis } from './types'

export const paceTrend: Analysis = {
  id: 'allure',
  title: 'Allure',
  scope: 'exercise',
  applies: (e) => e.metrics.includes('pace'),
  Component: ({ sets, exercise }) => {
    const points = bestPerDay(sets, (s) => s.actual.pace, 'min').map((p) => ({ date: p.date, value: p.value, detail: formatValues({ distance: p.set.actual.distance, duration: p.set.actual.duration }, exercise.distanceUnit) }))
    if (!points.length) return <NoData>Aucune allure enregistrée sur cette période.</NoData>
    return <>
      <p className="muted small">Meilleure allure de chaque séance, en min/km. Plus haut = plus rapide.</p>
      <TrendChart caption="Meilleure allure par séance" points={points} format={formatTime} reversed />
    </>
  },
}