import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router'
import { db } from '../../db/db'
import { weeksOf } from '../../db/program'
import { alive } from '../../db/repo'
import { addDays, fmtShort, isoDate, parseDate } from '../../domain/dates'
import { Empty, Page } from '../../ui'
import { ProgramNav } from './ProgramPage'

const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']

/** Position d'une date dans l'année, de 0 (1er janvier) à 1 (31 décembre au soir), bornée. */
const yearPos = (iso: string, year: number) => {
  const start = Date.UTC(year, 0, 1)
  const end = Date.UTC(year + 1, 0, 1)
  const d = parseDate(iso)
  const t = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())
  return Math.min(1, Math.max(0, (t - start) / (end - start)))
}
const pct = (x: number) => `${(x * 100).toFixed(3)}%`

interface Row { id: string; name: string; start: string; end: string; weeks: number; to: string }

/**
 * Vue de l'année façon Gantt : un cycle par ligne, une barre du lundi de sa première semaine au
 * dimanche de la dernière. Les semaines hors cycle sont regroupées sur une ligne. Toucher une barre
 * ouvre le cycle.
 */
export function YearPage() {
  const today = isoDate()
  const [year, setYear] = useState(parseDate(today).getFullYear())
  const data = useLiveQuery(async () => {
    const mesos = alive(await db.mesocycles.toArray()).filter((m) => !m.template)
    const rows: Row[] = []
    for (const m of mesos) {
      const weeks = await weeksOf(m.id)
      if (!weeks.length) continue
      rows.push({ id: m.id, name: m.name, start: weeks[0]!.startDate, end: addDays(weeks.at(-1)!.startDate, 6), weeks: weeks.length, to: `/programme/cycle/${m.id}` })
    }
    rows.sort((a, b) => a.start.localeCompare(b.start))
    return { rows, loose: await weeksOf(null) }
  }, [])
  if (!data) return null

  const y0 = `${year}-01-01`
  const y1 = `${year}-12-31`
  const rows = data.rows.filter((r) => r.end >= y0 && r.start <= y1)
  const loose = data.loose.filter((w) => addDays(w.startDate, 6) >= y0 && w.startDate <= y1)
  const years = [...data.rows.flatMap((r) => [r.start, r.end]), ...data.loose.map((w) => w.startDate)].map((d) => parseDate(d).getFullYear())
  const minYear = Math.min(year, ...years)
  const maxYear = Math.max(year, ...years)
  const thisYear = parseDate(today).getFullYear() === year

  return (
    <Page brand title="Programme">
      <ProgramNav />
      <div className="year-head">
        <button type="button" className="icon-btn" aria-label="Année précédente" disabled={year <= minYear} onClick={() => setYear(year - 1)}><ChevronLeft size={22} /></button>
        <h2 className="num">{year}</h2>
        <button type="button" className="icon-btn" aria-label="Année suivante" disabled={year >= maxYear} onClick={() => setYear(year + 1)}><ChevronRight size={22} /></button>
      </div>
      {!rows.length && !loose.length ? (
        <Empty title={`Aucun cycle en ${year}`}><p>Crée un cycle dans Planning : il apparaîtra ici sur l’année.</p></Empty>
      ) : (
        <section className="card gantt" aria-label={`Cycles de ${year}`}>
          <div className="gantt-row gantt-months" aria-hidden="true">
            <span className="gantt-label" />
            <span className="gantt-track">
              {MONTHS.map((m, i) => <span key={i} className="gantt-month" style={{ left: pct(yearPos(`${year}-${String(i + 1).padStart(2, '0')}-01`, year)) }}>{m}</span>)}
            </span>
          </div>
          {rows.map((r) => {
            const left = yearPos(r.start, year)
            const width = Math.max(yearPos(addDays(r.end, 1), year) - left, 0.006)
            const state = r.end < today ? 'past' : r.start <= today ? 'now' : 'next'
            return (
              <Link key={r.id} to={r.to} className="gantt-row" data-state={state}
                aria-label={`${r.name}, du ${fmtShort(r.start)} au ${fmtShort(r.end)}, ${r.weeks} semaine${r.weeks > 1 ? 's' : ''}`}>
                <span className="gantt-label">{r.name}</span>
                <span className="gantt-track">
                  <Grid year={year} />
                  <span className="gantt-bar" style={{ left: pct(left), width: pct(width) }} />
                  {thisYear && <span className="gantt-today" style={{ left: pct(yearPos(today, year)) }} />}
                </span>
              </Link>
            )
          })}
          {loose.length > 0 && (
            <div className="gantt-row" data-state="loose">
              <span className="gantt-label">Hors cycle</span>
              <span className="gantt-track">
                <Grid year={year} />
                {loose.map((w) => (
                  <Link key={w.id} to={`/programme/semaine/${w.id}`} className="gantt-bar gantt-week" aria-label={`${w.name}, semaine du ${fmtShort(w.startDate)}`}
                    style={{ left: pct(yearPos(w.startDate, year)), width: pct(Math.max(yearPos(addDays(w.startDate, 7), year) - yearPos(w.startDate, year), 0.006)) }} />
                ))}
                {thisYear && <span className="gantt-today" style={{ left: pct(yearPos(today, year)) }} />}
              </span>
            </div>
          )}
          {thisYear && <p className="muted small">Trait vertical : aujourd’hui ({fmtShort(today)}). Toucher une barre ouvre le cycle.</p>}
          {!thisYear && <p className="muted small">Toucher une barre ouvre le cycle.</p>}
        </section>
      )}
    </Page>
  )
}

/** Séparations des mois, en filigrane. */
function Grid({ year }: { year: number }) {
  return <>{MONTHS.slice(1).map((_, i) => <span key={i} className="gantt-grid" style={{ left: pct(yearPos(`${year}-${String(i + 2).padStart(2, '0')}-01`, year)) }} />)}</>
}
