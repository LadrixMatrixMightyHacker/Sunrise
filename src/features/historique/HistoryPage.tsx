import { ChevronRight } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { db } from '../../db/db'
import { alive } from '../../db/repo'
import { capitalize, fmtFull, fmtMonth, parseDate } from '../../domain/dates'
import { formatLength, formatMetric, formatNumber, formatValues } from '../../domain/metrics'
import { sessionTotals } from '../../domain/stats'
import type { Exercise, SessionLog, SetLog, Settings } from '../../domain/types'
import { ANALYSES } from '../../analyses'
import { ExerciseProgress, mainMetric } from '../../analyses/progress'
import { Empty, Page, Segmented, SubNav } from '../../ui'
import { useLibrary, useSettings, type Library } from '../../ui/data'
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
  const exercise = library.byId.get(selected)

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
          {exercise && doneSets.some((s) => s.exerciseId === selected)
            ? <ByExercise sets={doneSets.filter((s) => s.exerciseId === selected)} logs={data.logs} exercise={exercise} settings={settings} library={library} />
            : <Empty title="Jamais fait"><p>Cet exercice aura son historique ici dès ta première série validée.</p></Empty>}
        </>
      )}
    </Page>
  )
}

/** Analyse regroupe les graphiques, l'historique et le poids, chacun à sa propre adresse. */
export const AnalyseNav = () => <SubNav label="Vue de l’analyse" links={[{ to: '/analyse', label: 'Graphiques' }, { to: '/analyse/historique', label: 'Historique' }, { to: '/analyse/poids', label: 'Poids' }]} />

/** Résultat d'une séance en une ligne : distance et allure, ou séries et tonnage, puis durée. */
function outcome(log: SessionLog, sets: SetLog[]): string {
  const { done, distance, pace, tonnage } = sessionTotals(sets)
  return [
    distance > 0 && formatMetric('distance', distance, distance >= 1000 ? 'km' : 'm'),
    pace !== null && formatMetric('pace', pace, 'km'),
    // Une série de course validée ne dit rien de plus que sa distance ; une séance incomplète, si.
    (!distance || done.length < sets.length) && `${done.length}/${sets.length} série${sets.length > 1 ? 's' : ''}`,
    tonnage > 0 && `${formatNumber(tonnage, 0)} kg`,
    log.finishedAt && formatLength(log.finishedAt - log.startedAt),
  ].filter(Boolean).join(' · ')
}

const MONTHS_SHOWN = 3

function ByDate({ logs, bySession }: { logs: SessionLog[]; bySession: Map<string, SetLog[]> }) {
  const [shown, setShown] = useState(MONTHS_SHOWN)
  const months = [...Map.groupBy(logs, (l) => l.date.slice(0, 7))]
  return <>{months.slice(0, shown).map(([month, list]) => (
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
                <span className="muted small num">{outcome(l, sets)}</span>
              </span>
              <ChevronRight size={20} className="muted" />
            </Link>
          )
        })}
      </div>
    </section>
  ))}
    {months.length > shown && <button type="button" className="btn" onClick={() => setShown(shown + MONTHS_SHOWN)}>Afficher les mois précédents</button>}
  </>
}

/** Bilan d'un exercice, le même dans Historique et dans la fiche : courbes, records, puis séances. */
export function ByExercise({ sets, logs, exercise, settings, library }: { sets: SetLog[]; logs: SessionLog[]; exercise: Exercise; settings: Settings; library: Library }) {
  const unit = exercise.distanceUnit
  const sessions = logs.map((log) => ({ log, sets: sets.filter((s) => s.sessionLogId === log.id).sort((a, b) => a.index - b.index) })).filter((x) => x.sets.length)
  // Avec une charge, « Charge et 1RM » montre déjà la progression.
  const loaded = mainMetric(exercise, sets) === 'load'
  return (
    <>
      {!loaded && <section className="card"><h2>Progression</h2><ExerciseProgress exercise={exercise} sets={sets} /></section>}
      {ANALYSES.map((a) => a.scope === 'exercise' && a.applies(exercise) && (loaded || a.id !== 'charge-1rm') && (
        <section key={a.id} className="card"><h2>{a.title}</h2><a.Component sets={sets} exercise={exercise} settings={settings} library={library} /></section>
      ))}
      <h2 className="section-title">Séances</h2>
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