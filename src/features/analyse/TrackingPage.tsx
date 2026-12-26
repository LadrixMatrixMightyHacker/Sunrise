import { Check, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { db } from '../../db/db'
import { alive, patch } from '../../db/repo'
import { SETTINGS_ID } from '../../db/seed'
import { capitalize, fmtFull, fmtMonth, fmtShort, fmtWeek, parseDate } from '../../domain/dates'
import { formatLength, formatMetric, formatNumber } from '../../domain/metrics'
import { sessionTotals } from '../../domain/stats'
import { completionMethod, COMPLETIONS, firstDate, formatPercent, monthOfWeek, periodStats, plannedDays, recentWeeks, sessionCompletion, weeksOfMonth, type CompletionMethod, type PeriodStats, type Slot, type TrackingData } from '../../domain/tracking'
import type { SessionLog, SetLog } from '../../domain/types'
import { shiftStart, startOf, type Scope } from '../../domain/weight'
import { Empty, Page, Segmented } from '../../ui'
import { useToday } from '../../ui/BrandBar'
import { useSettings } from '../../ui/data'
import { AnalyseNav } from './AnalyseNav'

const WEEKS = 8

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
    return { input, weeks: recentWeeks(WEEKS, input), month: periodStats('month', startOf('month', today), input) }
  }, [data, method, today])
  if (!data || !stats) return null
  const week = stats.weeks[0]!
  const month = stats.month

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
        {scope === 'week' ? <Weeks rows={stats.weeks} /> : <Month data={stats.input} />}
      </section>
      <h2 className="section-title">Historique</h2>
      {data.logs.length
        ? <ByDate logs={data.logs} bySession={stats.input.bySession} method={method} />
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

const STATES: Record<Slot['state'], string> = { done: 'faite', missed: 'manquée', todo: 'à faire' }
const slotLabel = (s: Slot) => `${s.name}, ${fmtShort(s.date)}, ${STATES[s.state]}${s.state === 'done' && s.completion !== null ? `, complétion ${formatPercent(s.completion)}` : ''}`

/** Contenu d'un carré : la complétion d'une séance faite, une coche si rien n'y était prévu, une croix si manquée. */
function Square({ slot }: { slot: Slot }) {
  return (
    <span className="slot num" data-state={slot.state} role="img" aria-label={slotLabel(slot)}>
      {slot.state === 'missed' ? <X size={16} strokeWidth={3} aria-hidden />
        : slot.state === 'done' && (slot.completion === null ? <Check size={16} strokeWidth={3} aria-hidden /> : formatPercent(slot.completion).replace(/\D/g, ''))}
    </span>
  )
}

const Legend = () => (
  <p className="slot-legend small">
    <span><i className="slot" data-state="done" />Faite, en %</span>
    <span><i className="slot" data-state="missed"><X size={12} strokeWidth={3} aria-hidden /></i>Manquée</span>
    <span><i className="slot" data-state="todo" />À faire</span>
  </p>
)

/** Une ligne par semaine : un carré par séance prévue (et par séance hors programme), la complétion au bout. */
function Weeks({ rows }: { rows: PeriodStats[] }) {
  return (
    <>
      <Legend />
      <ul className="slot-weeks">{rows.map((r, i) => (
        <li key={r.start}>
          <span className="small muted">{i ? fmtWeek(r.start) : 'Cette semaine'}</span>
          <div className="slot-row">{r.slots.length ? r.slots.map((s) => <Square key={s.id} slot={s} />) : <span className="slot-none muted small">Aucune séance</span>}</div>
          <b className="num">{r.completion === null ? '–' : formatPercent(r.completion)}</b>
        </li>
      ))}</ul>
      {rows.some((r) => r.slots.some((s) => s.state === 'done' && s.completion === null)) && <p className="muted small">Coche seule : séance libre, sans complétion.</p>}
    </>
  )
}

/** Un camembert par semaine du mois : une part par séance, la complétion de la semaine au centre. */
function Month({ data }: { data: TrackingData }) {
  const last = monthOfWeek(data.today)
  const [month, setMonth] = useState(last)
  const shift = (n: number) => setMonth(shiftStart({ scope: 'month', start: month }, n))
  const weeks = weeksOfMonth(month, data)
  return (
    <>
      <div className="year-head">
        <button type="button" className="icon-btn" aria-label="Mois précédent" disabled={month <= monthOfWeek(firstDate(data))} onClick={() => shift(-1)}><ChevronLeft size={22} /></button>
        <h3>{capitalize(fmtMonth(month))}</h3>
        <button type="button" className="icon-btn" aria-label="Mois suivant" disabled={month >= last} onClick={() => shift(1)}><ChevronRight size={22} /></button>
      </div>
      <Legend />
      <div className="pies" data-count={weeks.length}>{weeks.map((w) => <Pie key={w.start} week={w} />)}</div>
    </>
  )
}

const R = 42
function Pie({ week }: { week: PeriodStats }) {
  const { slots, completion } = week
  // Parts groupées par état : faites, manquées, puis à faire.
  const sorted = (['done', 'missed', 'todo'] as const).flatMap((state) => slots.filter((s) => s.state === state))
  const part = 100 / Math.max(1, sorted.length)
  const count = (state: Slot['state']) => slots.filter((s) => s.state === state).length
  const detail = [count('done') > 0 && plural(count('done'), 'faite'), count('missed') > 0 && plural(count('missed'), 'manquée'), count('todo') > 0 && `${count('todo')} à faire`].filter(Boolean)
  const value = completion === null ? '–' : formatPercent(completion)
  return (
    <figure className="pie">
      <svg viewBox="0 0 100 100" role="img" aria-label={`Semaine du ${fmtShort(week.start)} : complétion ${value}, ${detail.join(', ') || 'aucune séance'}`}>
        {!sorted.length && <circle cx="50" cy="50" r={R} className="pie-part" data-state="todo" />}
        {sorted.map((s, i) => (
          <circle key={s.id} cx="50" cy="50" r={R} className="pie-part" data-state={s.state} pathLength={100} transform="rotate(-90 50 50)"
            strokeDasharray={sorted.length === 1 ? undefined : `${part - 1.5} ${100 - part + 1.5}`} strokeDashoffset={-i * part} />
        ))}
        <text x="50" y="50" dominantBaseline="central" textAnchor="middle">{value}</text>
      </svg>
      <figcaption><b className="small">{fmtShort(week.start)}</b>{detail.length ? detail.map((d) => <span key={String(d)} className="muted">{d}</span>) : <span className="muted">Aucune séance</span>}</figcaption>
    </figure>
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
          const completion = sessionCompletion(l, sets, method)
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
