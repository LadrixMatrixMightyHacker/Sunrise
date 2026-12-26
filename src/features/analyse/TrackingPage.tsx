import { ChevronRight } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { db } from '../../db/db'
import { alive, patch } from '../../db/repo'
import { SETTINGS_ID } from '../../db/seed'
import { capitalize, fmtFull, fmtMonth, parseDate } from '../../domain/dates'
import { formatLength, formatMetric, formatNumber } from '../../domain/metrics'
import { sessionTotals } from '../../domain/stats'
import { completionMethod, completionOf, COMPLETIONS, formatPercent, periodLabel, plannedDays, recentPeriods, type CompletionMethod, type PeriodStats } from '../../domain/tracking'
import type { SessionLog, SetLog } from '../../domain/types'
import type { Scope } from '../../domain/weight'
import { Empty, Page, Segmented } from '../../ui'
import { useToday } from '../../ui/BrandBar'
import { useSettings } from '../../ui/data'
import { AnalyseNav } from './AnalyseNav'

const WEEKS = 8
const MONTHS = 6

/** Analyse > Suivi : séances faites et complétion, par semaine et par mois, puis l'historique par date. */
export function TrackingPage() {
  const today = useToday()
  const method = completionMethod(useSettings().completion)
  const [scope, setScope] = useState<Scope>('week')
  const data = useLiveQuery(async () => ({
    logs: alive(await db.sessionLogs.toArray()).filter((l) => l.finishedAt).sort((a, b) => b.startedAt - a.startedAt),
    sets: alive(await db.setLogs.toArray()),
    plan: plannedDays(alive(await db.plannedSessions.toArray()), alive(await db.weeks.toArray())),
  }), [])
  const stats = useMemo(() => {
    if (!data) return null
    const bySession = Map.groupBy(data.sets, (s) => s.sessionLogId)
    const input = { logs: data.logs, plan: data.plan, bySession, method, today }
    return { bySession, week: recentPeriods('week', WEEKS, input), month: recentPeriods('month', MONTHS, input) }
  }, [data, method, today])
  if (!data || !stats) return null
  const week = stats.week[0]!
  const month = stats.month[0]!

  return (
    <Page brand title="Analyse">
      <AnalyseNav />
      <section className="card">
        <h2>Séances faites</h2>
        <div className="track-now">
          <Now label="Cette semaine" stats={week} />
          <Now label="Ce mois-ci" stats={month} />
        </div>
      </section>
      <section className="card">
        <h2>Complétion des séances</h2>
        <div className="figures">
          <div className="figure"><b className="num">{week.completion === null ? '–' : formatPercent(week.completion)}</b><span>Cette semaine</span></div>
          <div className="figure"><b className="num">{month.completion === null ? '–' : formatPercent(month.completion)}</b><span>Ce mois-ci</span></div>
        </div>
        <Segmented label="Calcul de la complétion" value={method} onChange={(completion) => void patch('settings', SETTINGS_ID, { completion })}
          options={COMPLETIONS.map((c) => ({ value: c.id, label: c.label }))} />
        <p className="muted small">{COMPLETIONS.find((c) => c.id === method)!.help} Une séance manquée compte 0 %, une séance à venir ne compte pas.</p>
      </section>
      <section className="card">
        <h2>Évolution</h2>
        <Segmented label="Regrouper" value={scope} onChange={setScope} options={[{ value: 'week', label: 'Par semaine' }, { value: 'month', label: 'Par mois' }]} />
        <Evolution rows={stats[scope]} />
      </section>
      <h2 className="section-title">Historique</h2>
      {data.logs.length
        ? <ByDate logs={data.logs} bySession={stats.bySession} method={method} />
        : <Empty title="Aucune séance enregistrée"><p>Tes séances terminées apparaîtront ici, série par série.</p></Empty>}
    </Page>
  )
}

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`

/** Total des séances faites, puis où en est le programme de la période. */
function Now({ label, stats }: { label: string; stats: PeriodStats }) {
  const { done, planned, plannedDone, missed, left } = stats
  return (
    <div className="figure">
      <span>{label}</span>
      <b className="num">{plural(done, 'séance')}</b>
      {planned > 0 ? (
        <>
          <div className="progress" role="progressbar" aria-label={`Programme, ${label.toLowerCase()}`} aria-valuenow={plannedDone} aria-valuemin={0} aria-valuemax={planned}>
            <i style={{ width: `${(plannedDone / planned) * 100}%` }} />
          </div>
          <span className="num">Programme : {plannedDone}/{planned}</span>
          <span className="num">{[missed > 0 && plural(missed, 'manquée'), left > 0 && `${left} à venir`].filter(Boolean).join(', ') || 'Tout est fait'}</span>
        </>
      ) : <span>Rien de prévu au programme</span>}
    </div>
  )
}

/** Un tableau plutôt qu'un graphique à deux axes : séances (barre), programme et complétion sur une ligne. */
function Evolution({ rows }: { rows: PeriodStats[] }) {
  const max = Math.max(1, ...rows.map((r) => r.done))
  const withPlan = rows.some((r) => r.planned)
  return (
    <table className="track-table">
      <thead><tr><th>{rows[0]!.scope === 'week' ? 'Semaine' : 'Mois'}</th><th className="track-bar">Séances</th>{withPlan && <th className="nowrap">Prog.</th>}<th className="nowrap">Complétion</th></tr></thead>
      <tbody>{rows.map((r, i) => (
        <tr key={r.start}>
          <td>{i ? periodLabel(r) : 'En cours'}</td>
          <td className="track-bar"><span><i style={{ width: `${(r.done / max) * 100}%` }} /><b>{r.done}</b></span></td>
          {withPlan && <td className="nowrap">{r.planned ? `${r.plannedDone}/${r.planned}` : '–'}</td>}
          <td className="nowrap">{r.completion === null ? '–' : formatPercent(r.completion)}</td>
        </tr>
      ))}</tbody>
    </table>
  )
}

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
  ].filter((x) => typeof x === 'string').map((x) => x.replaceAll(' ', '\u00a0')).join(' · ')
}

const MONTHS_SHOWN = 3

function ByDate({ logs, bySession, method }: { logs: SessionLog[]; bySession: Map<string, SetLog[]>; method: CompletionMethod }) {
  const [shown, setShown] = useState(MONTHS_SHOWN)
  const months = [...Map.groupBy(logs, (l) => l.date.slice(0, 7))]
  return <>{months.slice(0, shown).map(([month, list]) => (
    <section key={month} className="stack">
      <h3>{capitalize(fmtMonth(`${month}-01`))}</h3>
      <div className="list">
        {list.map((l) => {
          const sets = bySession.get(l.id) ?? []
          const completion = completionOf(sets, method)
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
              {completion !== null && <span className="badge num" aria-label={`Complétion ${formatPercent(completion)}`}>{formatPercent(completion)}</span>}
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
