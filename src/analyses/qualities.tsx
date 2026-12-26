import { useState } from 'react'
import { addDays, mondayOf } from '../domain/dates'
import type { SetLog } from '../domain/types'
import { Segmented } from '../ui'
import { NoData, RadarWeb, WeekStack } from './charts'
import type { Analysis, GlobalAnalysisProps } from './types'

/**
 * Qualités développées : une branche par catégorie (force, course, kick-boxing…), mesurée en
 * nombre de séances où la catégorie a été travaillée (une sortie de 10 km pèse autant qu'une
 * séance de squat), ramené sur 100 pour la catégorie la plus travaillée des deux périodes.
 */
function Qualities({ sets, previous, library }: GlobalAnalysisProps) {
  const [view, setView] = useState<'toile' | 'semaines'>('toile')
  const count = (list: SetLog[]) => {
    const seen = new Map<string, Set<string>>()
    for (const s of list) {
      const c = library.byId.get(s.exerciseId)?.categoryId
      if (c) seen.set(c, (seen.get(c) ?? new Set()).add(s.sessionLogId))
    }
    return new Map([...seen].map(([c, ids]) => [c, ids.size]))
  }
  const now = count(sets)
  const before = previous ? count(previous) : undefined
  const cats = library.categories.filter((c) => now.has(c.id) || before?.has(c.id) || c.builtin)
  if (cats.length < 3 || !now.size) return <NoData>Il faut des séances dans au moins une catégorie pour dessiner la toile.</NoData>
  const max = Math.max(1, ...now.values(), ...(before?.values() ?? []))
  const scale = (m: Map<string, number>) => cats.map((c) => Math.round(((m.get(c.id) ?? 0) / max) * 100))
  const hasBefore = !!before && before.size > 0
  return (
    <>
      <Segmented label="Vue des qualités" value={view} onChange={setView} options={[{ value: 'toile', label: 'Toile' }, { value: 'semaines', label: 'Par semaine' }]} />
      {view === 'toile' ? (
        <>
          <p className="muted small">Séances par catégorie, la plus travaillée valant 100.{hasBefore ? ' En pointillé, la période précédente de même durée.' : ''}</p>
          <RadarWeb caption="Répartition des séances par catégorie" axes={cats.map((c) => c.name)} current={scale(now)} previous={hasBefore ? scale(before) : undefined} />
        </>
      ) : <ByWeek sets={sets} library={library} />}
    </>
  )
}

/** Séances par catégorie et par semaine (lundi), toutes les semaines de la période, même vides. */
function ByWeek({ sets, library }: Pick<GlobalAnalysisProps, 'sets' | 'library'>) {
  const seen = new Map<string, Map<string, Set<string>>>()
  for (const s of sets) {
    const c = library.byId.get(s.exerciseId)?.categoryId
    if (!c) continue
    const w = mondayOf(s.date)
    const week = seen.get(w) ?? new Map<string, Set<string>>()
    week.set(c, (week.get(c) ?? new Set()).add(s.sessionLogId))
    seen.set(w, week)
  }
  if (!seen.size) return <NoData>Aucune séance sur cette période.</NoData>
  const used = library.categories.filter((c) => [...seen.values()].some((w) => w.has(c.id)))
  const first = [...seen.keys()].sort()[0]!
  const last = [...seen.keys()].sort().at(-1)!
  const weeks: ({ week: string } & Record<string, number | string>)[] = []
  for (let w = first; w <= last; w = addDays(w, 7)) {
    weeks.push({ week: w, ...Object.fromEntries(used.map((c) => [c.id, seen.get(w)?.get(c.id)?.size ?? 0])) })
  }
  return (
    <>
      <p className="muted small">Nombre de séances par catégorie, chaque semaine.</p>
      <WeekStack caption="Séances par catégorie et par semaine" weeks={weeks} keys={used.map((c) => ({ key: c.id, label: c.name, color: `var(--c-${c.color})` }))} />
    </>
  )
}

export const qualities: Analysis = { id: 'qualites', title: 'Qualités développées', scope: 'global', tab: 'general', Component: Qualities }
