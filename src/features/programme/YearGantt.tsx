import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router'
import { db } from '../../db/db'
import { weeksOf } from '../../db/program'
import { alive } from '../../db/repo'
import { addDays, fmtShort, isoDate, parseDate } from '../../domain/dates'

const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']

const MONTHS_BEFORE = 3
/** Premier jour du mois situé `n` mois après celui de `iso`. */
const monthStart = (iso: string, n: number) => {
  const d = parseDate(iso)
  return isoDate(new Date(d.getFullYear(), d.getMonth() + n, 1))
}
const day = (iso: string) => { const d = parseDate(iso); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) }
/** Position d'une date dans la fenêtre, de 0 (`from`) à 1 (`to`, exclu), bornée. */
const position = (iso: string, from: string, to: string) => Math.min(1, Math.max(0, (day(iso) - day(from)) / (day(to) - day(from))))
const monthLabel = (iso: string) => parseDate(iso).toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' })
const pct = (x: number) => `${(x * 100).toFixed(3)}%`

interface Row { id: string; name: string; start: string; end: string; weeks: number; to: string }

/**
 * Douze mois glissants façon Gantt, en tête de Programme > Planning (review du 22/12) : un cycle par ligne,
 * une barre du lundi de sa première semaine au dimanche de la dernière. Les décharges ne s'y voient
 * pas : elles ne s'affichent que dans leur cycle. Toucher une barre ouvre le cycle. Rien ne s'affiche sans aucun cycle.
 */
export function YearGantt() {
  const today = isoDate()
  // Décalage de la fenêtre, en mois : elle commence 3 mois avant aujourd'hui, pour garder le cycle en cours et la suite.
  const [shift, setShift] = useState(0)
  const data = useLiveQuery(async () => {
    const mesos = alive(await db.mesocycles.toArray()).filter((m) => !m.template)
    const rows: Row[] = []
    for (const m of mesos) {
      const weeks = await weeksOf(m.id)
      if (!weeks.length) continue
      rows.push({ id: m.id, name: m.name, start: weeks[0]!.startDate, end: addDays(weeks.at(-1)!.startDate, 6), weeks: weeks.length, to: `/programme/cycle/${m.id}` })
    }
    rows.sort((a, b) => a.start.localeCompare(b.start))
    return { rows }
  }, [])
  if (!data) return null

  const from = monthStart(today, shift - MONTHS_BEFORE)
  const to = monthStart(from, 12)
  const last = addDays(to, -1)
  const months = Array.from({ length: 12 }, (_, i) => monthStart(from, i))
  const rows = data.rows.filter((r) => r.end >= from && r.start <= last)
  const before = data.rows.some((r) => r.start < from)
  const after = data.rows.some((r) => r.end > last)
  const showsToday = today >= from && today <= last
  const at = (iso: string) => pct(position(iso, from, to))
  const range = `${monthLabel(from)} – ${monthLabel(last)}`

  if (!data.rows.length) return null
  return (
    <section className="card gantt" aria-label={`Cycles, ${range}`}>
      <div className="year-head">
        <button type="button" className="icon-btn" aria-label="Six mois plus tôt" disabled={!before && shift <= 0} onClick={() => setShift(shift - 6)}><ChevronLeft size={22} /></button>
        <h2 className="num" aria-live="polite">{range}</h2>
        <button type="button" className="icon-btn" aria-label="Six mois plus tard" disabled={!after && shift >= 0} onClick={() => setShift(shift + 6)}><ChevronRight size={22} /></button>
      </div>
      {!rows.length ? (
        <p className="muted">Aucun cycle sur ces 12 mois.</p>
      ) : (
        <>
          <div className="gantt-row gantt-months" aria-hidden="true">
            <span className="gantt-label" />
            <span className="gantt-track">
              {months.map((m) => <span key={m} className="gantt-month" style={{ left: at(m) }}>{MONTHS[parseDate(m).getMonth()]}</span>)}
            </span>
          </div>
          {rows.map((r) => {
            const left = position(r.start, from, to)
            const width = Math.max(position(addDays(r.end, 1), from, to) - left, 0.006)
            const state = r.end < today ? 'past' : r.start <= today ? 'now' : 'next'
            return (
              <Link key={r.id} to={r.to} className="gantt-row" data-state={state}
                aria-label={`${r.name}, du ${fmtShort(r.start)} au ${fmtShort(r.end)}, ${r.weeks} semaine${r.weeks > 1 ? 's' : ''}`}>
                <span className="gantt-label">{r.name}</span>
                <span className="gantt-track">
                  {months.slice(1).map((m) => <span key={m} className="gantt-grid" style={{ left: at(m) }} />)}
                  <span className="gantt-bar" style={{ left: pct(left), width: pct(width) }} />
                  {showsToday && <span className="gantt-today" style={{ left: at(today) }} />}
                </span>
              </Link>
            )
          })}
          {showsToday && <p className="muted small">Trait vertical : aujourd’hui ({fmtShort(today)}). Toucher une barre ouvre le cycle.</p>}
          {!showsToday && <p className="muted small">Toucher une barre ouvre le cycle.</p>}
        </>
      )}
    </section>
  )
}
