import { useState } from 'react'
import { formatNumber } from '../domain/metrics'
import { bestPerDay } from '../domain/stats'
import { Chip, ScrollRow } from '../ui'
import { MultiTrend, NoData, SERIES_COLORS, SERIES_DASHES } from './charts'
import type { Analysis, GlobalAnalysisProps } from './types'

const MAX = SERIES_COLORS.length

/** Progression des charges de plusieurs exercices sur un même graphique. */
function LoadsCombined({ sets, library }: GlobalAnalysisProps) {
  const loaded = sets.filter((s) => s.actual.load)
  // Exercices chargés, du plus travaillé au moins travaillé.
  const counts = Map.groupBy(loaded, (s) => s.exerciseId)
  const ranked = [...counts].sort((a, b) => b[1].length - a[1].length).map(([id]) => id).filter((id) => library.byId.has(id))
  const [picked, setPicked] = useState<string[] | null>(null)
  const chosen = (picked ?? ranked.slice(0, 3)).filter((id) => counts.has(id))
  if (!ranked.length) return <NoData>Aucune série avec charge sur cette période.</NoData>
  const toggle = (id: string) => setPicked(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id].slice(-MAX))
  const series = chosen.map((id, i) => ({
    key: id, label: library.byId.get(id)!.name, color: SERIES_COLORS[i]!, dash: SERIES_DASHES[i],
    points: bestPerDay(counts.get(id)!, (s) => s.actual.load).map((p) => ({ date: p.date, value: p.value })),
  }))
  return (
    <>
      <p className="muted small">Charge la plus lourde de chaque séance, en kg. Jusqu’à {MAX} exercices à la fois.</p>
      <ScrollRow>
        {ranked.map((id) => <Chip key={id} on={chosen.includes(id)} onClick={() => toggle(id)}>{library.byId.get(id)!.name}</Chip>)}
      </ScrollRow>
      {series.length ? <MultiTrend caption="Progression des charges par exercice" series={series} format={(v) => formatNumber(v, 1)} /> : <NoData>Choisis au moins un exercice.</NoData>}
    </>
  )
}

export const loadsCombined: Analysis = { id: 'charges', title: 'Progression des charges', scope: 'global', tab: 'exercices', Component: LoadsCombined }
