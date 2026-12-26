import { ChevronRight } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { db } from '../../db/db'
import { alive } from '../../db/repo'
import { capitalize, fmtFull, fmtMonth, parseDate } from '../../domain/dates'
import { doneLabel, formatLength, formatMetric, formatValues } from '../../domain/metrics'
import { personalRecords } from '../../domain/stats'
import type { Exercise, SessionLog, SetLog } from '../../domain/types'
import { ExerciseProgress } from '../../analyses/progress'
import { Empty, Page, Segmented, SubNav } from '../../ui'
import { useLibrary, useSettings } from '../../ui/data'
import { ExerciseSelect } from '../../ui/ExerciseSelect'

export function HistoryPage() {
  const library = useLibrary()
  const settings = useSettings()
  const [params, setParams] = useSearchParams()
  const view = params.get('vue') === 'exercice' ? 'exercice' : 'date'
  const data = useLiveQuery(async () => ({
    logs: alive(await db.sessionLogs.toArray()).filter((l) => l.finishedAt).sort((a, b) => b.startedAt - a.startedAt),
    sets: alive(await db.setLogs.toArray()),
  }), [])
  const bySession = useMemo(() => Map.groupBy(data?.sets ?? [], (s) => s.sessionLogId), [data])
  if (!data || !library) return null

  const finished = new Set(data.logs.map((l) => l.id))
  const doneSets = data.sets.filter((s) => s.done && finished.has(s.sessionLogId))
  const selected = params.get('exercice') ?? doneSets.toSorted((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0))[0]?.exerciseId ?? ''

  return (
    <Page brand title="Analyse">
      <AnalyseNav />
      <Segmented label="Classer l’historique" value={view} options={[{ value: 'date', label: 'Par date' }, { value: 'exercice', label: 'Par exercice' }]}
        onChange={(vue) => setParams({ vue }, { replace: true })} />
      {!data.logs.length && <Empty title="Aucune séance enregistrée"><p>Tes séances terminées apparaîtront ici, série par série.</p></Empty>}
      {view === 'date' && data.logs.length > 0 && <ByDate logs={data.logs} bySession={bySession} />}
      {view === 'exercice' && data.logs.length > 0 && (
        <>
          <ExerciseSelect library={library} sets={doneSets} value={selected} onChange={(exercice) => setParams({ vue: 'exercice', exercice }, { replace: true })} />
          {doneSets.some((s) => s.exerciseId === selected)
            ? <ByExercise sets={doneSets.filter((s) => s.exerciseId === selected)} logs={data.logs} exercise={library.byId.get(selected)} unit={library.byId.get(selected)?.distanceUnit ?? 'm'} formula={settings.formula} />
            : <Empty title="Jamais fait"><p>Cet exercice aura son historique ici dès ta première série validée.</p></Empty>}
        </>
      )}
    </Page>
  )
}

/** Analyse regroupe les graphiques, l'historique et le poids, chacun à sa propre adresse. */
export const AnalyseNav = () => <SubNav label="Vue de l’analyse" links={[{ to: '/analyse', label: 'Graphiques' }, { to: '/analyse/historique', label: 'Historique' }, { to: '/analyse/poids', label: 'Poids' }]} />

function ByDate({ logs, bySession }: { logs: SessionLog[]; bySession: Map<string, SetLog[]> }) {
  const months = Map.groupBy(logs, (l) => l.date.slice(0, 7))
  return [...months].map(([month, list]) => (
    <section key={month} className="stack">
      <h2>{capitalize(fmtMonth(`${month}-01`))}</h2>
      <div className="list">
        {list.map((l) => {
          const sets = bySession.get(l.id) ?? []
          return (
            <Link key={l.id} to={`/historique/${l.id}`} className="item">
              <span style={{ width: 40, textAlign: 'center', lineHeight: 1.2 }}>
                <b className="num" style={{ display: 'block', fontSize: 20 }}>{parseDate(l.date).getDate()}</b>
                <span className="muted small">{fmtFull(l.date).slice(0, 3)}</span>
              </span>
              <span className="grow">
                <span style={{ display: 'block', fontWeight: 600 }}>{l.name}</span>
                <span className="muted small">{doneLabel(sets.filter((s) => s.done).length, sets.length)}{l.finishedAt ? `, ${formatLength(l.finishedAt - l.startedAt)}` : ''}</span>
              </span>
              <ChevronRight size={20} className="muted" />
            </Link>
          )
        })}
      </div>
    </section>
  ))
}

export function ByExercise({ sets, logs, unit, formula, exercise }: { sets: SetLog[]; logs: SessionLog[]; unit: 'm' | 'km'; formula: string; exercise?: Exercise }) {
  const records = personalRecords(sets, formula)
  const sessions = logs.map((log) => ({ log, sets: sets.filter((s) => s.sessionLogId === log.id).sort((a, b) => a.index - b.index) })).filter((x) => x.sets.length)
  return (
    <>
      {exercise && sets.length > 0 && <section className="card"><h2>Progression</h2><ExerciseProgress exercise={exercise} sets={sets} /></section>}
      <div className="card figures">
        {records.map((r) => <div key={r.id} className="figure"><b>{formatMetric(r.metric, r.id === 'e1rm' ? Math.round(r.point.value * 10) / 10 : r.point.value, unit)}</b><span>{r.label}</span></div>)}
      </div>
      <div className="list">
        {sessions.map(({ log, sets: own }) => (
          <Link key={log.id} to={`/historique/${log.id}`} className="item">
            <span className="grow">
              <span className="muted small" style={{ display: 'block' }}>{capitalize(fmtFull(log.date))}, {log.name}</span>
              <span className="num" style={{ fontWeight: 600 }}>{own.map((s) => formatValues(s.actual, unit)).join('  /  ')}</span>
            </span>
            <ChevronRight size={20} className="muted" />
          </Link>
        ))}
      </div>
    </>
  )
}