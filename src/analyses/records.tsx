import { fmtFull } from '../domain/dates'
import { formatMetric, formatValues } from '../domain/metrics'
import { personalRecords } from '../domain/stats'
import { NoData } from './charts'
import type { Analysis } from './types'

export const records: Analysis = {
  id: 'records',
  title: 'Records personnels',
  scope: 'exercise',
  applies: () => true,
  Component: ({ sets, exercise, settings }) => {
    const list = personalRecords(sets, settings.formula)
    if (!list.length) return <NoData>Aucune performance chiffrée sur cette période.</NoData>
    return (
      <table>
        <thead><tr><th>Record</th><th>Série</th><th>Valeur</th></tr></thead>
        <tbody>
          {list.map((r) => (
            <tr key={r.id}>
              <td>{r.label}</td>
              <td className="muted small">{formatValues(r.point.set.actual, exercise.distanceUnit)}<br />{fmtFull(r.point.date)}</td>
              <td><b>{formatMetric(r.metric, r.id === 'e1rm' ? Math.round(r.point.value * 10) / 10 : r.point.value, exercise.distanceUnit)}</b></td>
            </tr>
          ))}
        </tbody>
      </table>
    )
  },
}