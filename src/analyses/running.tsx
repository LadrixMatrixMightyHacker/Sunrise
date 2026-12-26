import { useState } from 'react'
import { isoDate } from '../domain/dates'
import { formatLength, formatNumber, formatTime } from '../domain/metrics'
import { weeklyVolume } from '../domain/stats'
import { Chip, ScrollRow } from '../ui'
import { NoData, WeekLine } from './charts'
import type { Analysis, GlobalAnalysisProps } from './types'

const km = (m: number) => `${formatNumber(m / 1000, 1)} km`

/**
 * Suivi course : chaque type de course (sortie longue, fractionné, trail…) est un exercice de la
 * catégorie Course ; on filtre par type, on suit la distance par semaine et les meilleures allures.
 */
function Running({ sets, library }: GlobalAnalysisProps) {
  const runs = sets.filter((s) => library.byId.get(s.exerciseId)?.categoryId === 'cat-course' && (s.actual.distance || s.actual.duration))
  const types = [...new Set(runs.map((s) => s.exerciseId))].filter((id) => library.byId.has(id)).sort((a, b) => library.byId.get(a)!.name.localeCompare(library.byId.get(b)!.name, 'fr'))
  const [type, setType] = useState<string | null>(null)
  if (!runs.length) return <NoData>Aucune course enregistrée sur cette période.</NoData>
  const own = type ? runs.filter((s) => s.exerciseId === type) : runs
  const distance = own.reduce((t, s) => t + (s.actual.distance ?? 0), 0)
  const duration = own.reduce((t, s) => t + (s.actual.duration ?? 0), 0)
  const timed = own.filter((s) => s.actual.distance && s.actual.duration)
  const pace = timed.length ? timed.reduce((t, s) => t + s.actual.duration!, 0) / (timed.reduce((t, s) => t + s.actual.distance!, 0) / 1000) : null
  const weeks = weeklyVolume(own, 'distance', isoDate())
  const byType = types.map((id) => {
    const list = runs.filter((s) => s.exerciseId === id)
    const paces = list.map((s) => s.actual.pace).filter((p): p is number => !!p)
    return { id, name: library.byId.get(id)!.name, count: new Set(list.map((s) => s.sessionLogId)).size, km: list.reduce((t, s) => t + (s.actual.distance ?? 0), 0), best: paces.length ? Math.min(...paces) : null }
  })
  return (
    <>
      <ScrollRow>
        <Chip on={!type} onClick={() => setType(null)}>Toutes</Chip>
        {types.map((id) => <Chip key={id} on={type === id} onClick={() => setType(type === id ? null : id)}>{library.byId.get(id)!.name}</Chip>)}
      </ScrollRow>
      <div className="figures">
        <div className="figure"><b className="num">{km(distance)}</b><span>Distance</span></div>
        <div className="figure"><b className="num">{new Set(own.map((s) => s.sessionLogId)).size}</b><span>Sorties</span></div>
        <div className="figure"><b className="num">{formatLength(duration * 1000)}</b><span>Temps</span></div>
        {pace && <div className="figure"><b className="num">{formatTime(Math.round(pace))}</b><span>Allure moy. /km</span></div>}
      </div>
      {weeks.some((w) => w.value > 0) && <WeekLine caption="Distance par semaine" weeks={weeks} format={km} formatAxis={(v) => formatNumber(v / 1000, 0)} axisUnit={1000} />}
      {!type && byType.length > 1 && (
        <table>
          <thead><tr><th>Type</th><th className="nowrap">Sorties</th><th className="nowrap">km</th><th className="nowrap">Meilleure</th></tr></thead>
          <tbody>{byType.map((t) => <tr key={t.id}><td>{t.name}</td><td className="nowrap">{t.count}</td><td className="nowrap">{formatNumber(t.km / 1000, 0)}</td><td className="nowrap">{t.best ? formatTime(t.best) : '–'}</td></tr>)}</tbody>
        </table>
      )}
    </>
  )
}

export const running: Analysis = { id: 'course', title: 'Course', scope: 'global', tab: 'general', Component: Running }
