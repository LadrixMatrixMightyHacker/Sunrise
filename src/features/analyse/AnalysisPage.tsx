import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { ANALYSES } from '../../analyses'
import { db } from '../../db/db'
import { alive } from '../../db/repo'
import { addDays } from '../../domain/dates'
import { Empty, Page, Segmented } from '../../ui'
import { useLibrary, useSettings } from '../../ui/data'
import { AnalyseNav } from './AnalyseNav'
import { PERIODS, periodStart, type Period } from './period'

/** Analyse > Général : toile des qualités, course et volume par semaine. */
export default function AnalysisPage() {
  const library = useLibrary()
  const settings = useSettings()
  const [period, setPeriod] = useState<Period>('90')
  const all = useLiveQuery(async () => alive(await db.setLogs.toArray()).filter((s) => s.done), [])
  if (!all || !library) return null
  if (!all.length) return <Page brand title="Analyse"><AnalyseNav /><Empty title="Pas encore de données"><p>Valide des séries pendant tes séances : qualités, course et volume s’afficheront ici.</p></Empty></Page>

  const from = periodStart(period)
  const sets = all.filter((s) => s.date >= from)
  // Période précédente de même durée, pour comparer (toile d'araignée).
  const before = period === 'all' ? undefined : addDays(from, -Number(period))
  const previous = before === undefined ? undefined : all.filter((s) => s.date >= before && s.date < from)

  return (
    <Page brand title="Analyse" className="page-wide">
      <AnalyseNav />
      <Segmented label="Période" value={period} onChange={setPeriod} options={PERIODS} />
      <div className="analyses">{ANALYSES.map((a) => a.scope === 'global' && a.tab === 'general' && (
        <section key={a.id} className="card"><h2>{a.title}</h2><a.Component sets={sets} previous={previous} settings={settings} library={library} /></section>
      ))}</div>
    </Page>
  )
}
