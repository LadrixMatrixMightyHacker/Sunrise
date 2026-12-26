import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ANALYSES } from '../../analyses'
import { db } from '../../db/db'
import { alive } from '../../db/repo'
import { Empty, Page, Segmented } from '../../ui'
import { useLibrary, useSettings } from '../../ui/data'
import { ExerciseSelect } from '../../ui/ExerciseSelect'
import { ByExercise } from '../exercices/ByExercise'
import { AnalyseNav } from './AnalyseNav'
import { PERIODS, periodStart, type Period } from './period'

/** Analyse > Exercices : progression des charges de plusieurs exercices, puis le bilan d'un seul. */
export function ExercisesPage() {
  const library = useLibrary()
  const settings = useSettings()
  const [params, setParams] = useSearchParams()
  const [period, setPeriod] = useState<Period>('90')
  const one = useRef<HTMLHeadingElement>(null)
  const data = useLiveQuery(async () => ({
    logs: alive(await db.sessionLogs.toArray()).filter((l) => l.finishedAt).sort((a, b) => b.startedAt - a.startedAt),
    sets: alive(await db.setLogs.toArray()),
  }), [])
  // Arrivée depuis une séance, avec un exercice dans l'adresse : aller droit à son bilan.
  const [direct] = useState(() => params.has('exercice'))
  const ready = !!data && !!library
  useEffect(() => {
    if (ready && direct) one.current?.scrollIntoView()
  }, [ready, direct])
  if (!data || !library) return null

  const finished = new Set(data.logs.map((l) => l.id))
  const done = data.sets.filter((s) => s.done && finished.has(s.sessionLogId))
  if (!done.length) return <Page brand title="Analyse"><AnalyseNav /><Empty title="Pas encore de données"><p>Charges, records et séances de chaque exercice s’afficheront ici après ta première séance.</p></Empty></Page>
  const selected = params.get('exercice') ?? done.toSorted((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0))[0]!.exerciseId
  const exercise = library.byId.get(selected)
  const own = done.filter((s) => s.exerciseId === selected)
  const from = periodStart(period)
  const recent = done.filter((s) => s.date >= from)

  return (
    <Page brand title="Analyse">
      <AnalyseNav />
      {ANALYSES.map((a) => a.scope === 'global' && a.tab === 'exercices' && (
        <section key={a.id} className="card">
          <h2>{a.title}</h2>
          <Segmented label="Période" value={period} onChange={setPeriod} options={PERIODS} />
          <a.Component sets={recent} settings={settings} library={library} />
        </section>
      ))}
      <h2 ref={one} className="section-title">Par exercice</h2>
      <ExerciseSelect library={library} sets={done} value={selected} onChange={(exercice) => setParams({ exercice }, { replace: true })} />
      {exercise && own.length
        ? <ByExercise sets={own} logs={data.logs} exercise={exercise} settings={settings} library={library} />
        : <Empty title="Jamais fait"><p>Cet exercice aura son historique ici dès ta première série validée.</p></Empty>}
    </Page>
  )
}
