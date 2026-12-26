import { useState } from 'react'
import { isoDate } from '../domain/dates'
import { formatNumber } from '../domain/metrics'
import { VOLUMES, weeklyVolume, type VolumeKey } from '../domain/stats'
import { Segmented } from '../ui'
import { NoData, WeekLine } from './charts'
import type { Analysis, GlobalAnalysisProps } from './types'

const hours = (s: number) => {
  const min = Math.round(s / 60)
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`
}
const FORMATS: Record<VolumeKey, { full: (v: number) => string; axis: (v: number) => string; unit: number }> = {
  tonnage: { full: (v) => `${formatNumber(v, 0)} kg`, axis: (v) => formatNumber(v, 0), unit: 1 },
  duration: { full: hours, axis: (v) => `${formatNumber(v / 3600, 2)} h`, unit: 3600 },
  distance: { full: (v) => `${formatNumber(v / 1000, 1)} km`, axis: (v) => `${formatNumber(v / 1000, 2)} km`, unit: 1000 },
  sets: { full: (v) => `${v} séries`, axis: (v) => formatNumber(v, 1), unit: 1 },
}

/** Mesures qui ont un sens pour une catégorie : pas de tonnage pour la course, pas de distance au sac. */
function measuresFor(metrics: Set<string>): VolumeKey[] {
  return (Object.keys(VOLUMES) as VolumeKey[]).filter((k) =>
    k === 'sets' || (k === 'tonnage' ? metrics.has('load') && metrics.has('reps') : metrics.has(k)))
}

function WeeklyVolume({ sets, library }: GlobalAnalysisProps) {
  const [wanted, setKey] = useState<VolumeKey>('sets')
  const [category, setCategory] = useState('')
  const used = new Set(sets.map((s) => library.byId.get(s.exerciseId)?.categoryId))
  const categories = library.categories.filter((c) => used.has(c.id))
  const own = category ? sets.filter((s) => library.byId.get(s.exerciseId)?.categoryId === category) : sets
  // Champs réellement mesurés par les exercices travaillés, puis seulement les mesures non vides.
  const metrics = new Set(own.flatMap((s) => library.byId.get(s.exerciseId)?.metrics ?? []))
  const options = measuresFor(metrics).filter((k) => k === 'sets' || own.some((s) => VOLUMES[k].of(s) > 0))
  const key = options.includes(wanted) ? wanted : options[0]!
  const weeks = weeklyVolume(own, key, isoDate())
  return (
    <>
      <select className="input" aria-label="Catégorie" value={category} onChange={(e) => setCategory(e.target.value)}>
        <option value="">Toutes les catégories</option>
        {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      {options.length > 1 && <Segmented label="Mesure du volume" value={key} onChange={setKey} options={options.map((value) => ({ value, label: VOLUMES[value].label }))} />}
      {weeks.some((w) => w.value > 0)
        ? <WeekLine caption={`${VOLUMES[key].label} par semaine`} weeks={weeks} format={FORMATS[key].full} formatAxis={FORMATS[key].axis} axisUnit={FORMATS[key].unit} />
        : <NoData>Rien à afficher pour cette mesure sur cette période.</NoData>}
    </>
  )
}

export const weeklyVolumeAnalysis: Analysis = { id: 'volume', title: 'Volume par semaine', scope: 'global', tab: 'general', Component: WeeklyVolume }