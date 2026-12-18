import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { ANALYSES } from '../../analyses'
import { db } from '../../db/db'
import { alive } from '../../db/repo'
import { addDays, isoDate } from '../../domain/dates'
import { Empty, Page, Segmented } from '../../ui'
import { AnalyseNav } from '../historique/HistoryPage'
import { useLibrary, useSettings } from '../../ui/data'
import { ExerciseSelect } from '../../ui/ExerciseSelect'

type Period = '42' | '90' | '365' | 'all'

export default function AnalysisPage() {
  const library = useLibrary()
  const settings = useSettings()
  const [period, setPeriod] = useState<Period>('90')
  const [chosen, setChosen] = useState<string | null>(null)
  const all = useLiveQuery(async () => alive(await db.setLogs.toArray()).filter((s) => s.done), [])
  if (!all || !library) return null
  if (!all.length) return <Page brand title="Analyse"><AnalyseNav /><Empty title="Pas encore de données"><p>Valide des séries pendant tes séances : charges, 1RM et volume s’afficheront ici.</p></Empty></Page>

  const from = period === 'all' ? '' : addDays(isoDate(), -Number(period))
  const sets = all.filter((s) => s.date >= from)
  // Période précédente de même durée, pour comparer (toile d'araignée).
  const before = period === 'all' ? undefined : addDays(from, -Number(period))
  const previous = before === undefined ? undefined : all.filter((s) => s.date >= before && s.date < from)
  // Par défaut, le dernier exercice chargé travaillé : c'est lui qui a une courbe de 1RM.
  const recent = all.toSorted((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0))
  const exerciseId = chosen ?? (recent.find((s) => s.actual.load) ?? recent[0]!).exerciseId
  const exercise = library.byId.get(exerciseId)
  const own = sets.filter((s) => s.exerciseId === exerciseId)

  return (
    <Page brand title="Analyse">
      <AnalyseNav />
      <Segmented label="Période" value={period} onChange={setPeriod}
        options={[{ value: '42', label: '6 sem.' }, { value: '90', label: '3 mois' }, { value: '365', label: '1 an' }, { value: 'all', label: 'Tout' }]} />
      <h2 className="section-title">Tous les exercices</h2>
      {ANALYSES.map((a) => a.scope === 'global' && (
        <section key={a.id} className="card"><h2>{a.title}</h2><a.Component sets={sets} previous={previous} settings={settings} library={library} /></section>
      ))}
      <h2 className="section-title">Par exercice</h2>
      <ExerciseSelect library={library} sets={all} value={exerciseId} onChange={setChosen} />
      {exercise && ANALYSES.map((a) => a.scope === 'exercise' && a.applies(exercise) && (
        <section key={a.id} className="card"><h2>{a.title}</h2><a.Component sets={own} exercise={exercise} settings={settings} library={library} /></section>
      ))}
    </Page>
  )
}