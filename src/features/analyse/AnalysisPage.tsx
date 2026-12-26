import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { ANALYSES } from '../../analyses'
import { db } from '../../db/db'
import { alive } from '../../db/repo'
import { addDays, isoDate } from '../../domain/dates'
import { Empty, Page, Segmented } from '../../ui'
import { AnalyseNav } from '../historique/HistoryPage'
import { useLibrary, useSettings } from '../../ui/data'

type Period = '42' | '90' | '365' | 'all'

export default function AnalysisPage() {
  const library = useLibrary()
  const settings = useSettings()
  const [period, setPeriod] = useState<Period>('90')
  const all = useLiveQuery(async () => alive(await db.setLogs.toArray()).filter((s) => s.done), [])
  if (!all || !library) return null
  if (!all.length) return <Page brand title="Analyse"><AnalyseNav /><Empty title="Pas encore de données"><p>Valide des séries pendant tes séances : charges, 1RM et volume s’afficheront ici.</p></Empty></Page>

  const from = period === 'all' ? '' : addDays(isoDate(), -Number(period))
  const sets = all.filter((s) => s.date >= from)
  // Période précédente de même durée, pour comparer (toile d'araignée).
  const before = period === 'all' ? undefined : addDays(from, -Number(period))
  const previous = before === undefined ? undefined : all.filter((s) => s.date >= before && s.date < from)

  return (
    <Page brand title="Analyse" className="page-wide">
      <AnalyseNav />
      <Segmented label="Période" value={period} onChange={setPeriod}
        options={[{ value: '42', label: '6 sem.' }, { value: '90', label: '3 mois' }, { value: '365', label: '1 an' }, { value: 'all', label: 'Tout' }]} />
      <div className="analyses">{ANALYSES.map((a) => a.scope === 'global' && (
        <section key={a.id} className="card"><h2>{a.title}</h2><a.Component sets={sets} previous={previous} settings={settings} library={library} /></section>
      ))}</div>
      <div className="list">
        <Link to="/analyse/historique?vue=exercice" className="item">
          <span className="grow">
            <span style={{ display: 'block', fontWeight: 600 }}>Un exercice en particulier</span>
            <span className="muted small">Courbes, records et séances</span>
          </span>
          <ChevronRight size={20} className="muted" />
        </Link>
      </div>
    </Page>
  )
}