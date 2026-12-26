import { addDays, mondayOf } from './dates'
import { shiftStart, startOf, type Scope } from './weight'
import type { MetricKey, PlannedSession, SessionLog, SetLog, Week } from './types'

/* ---------- Complétion d'une séance ---------- */

export type CompletionMethod = 'volume' | 'sets' | 'strict'

/** Manières de calculer la complétion, au choix dans Analyse > Suivi. La première est celle par défaut. */
export const COMPLETIONS: { id: CompletionMethod; label: string; help: string }[] = [
  { id: 'volume', label: 'Volume', help: 'Part du travail prévu réellement faite. 4 reps sur 5 à la charge prévue comptent 80 % ; faire plus que prévu ne dépasse pas 100 %.' },
  { id: 'sets', label: 'Séries', help: 'Séries validées sur séries prévues, quels que soient les chiffres réalisés.' },
  { id: 'strict', label: 'Objectifs', help: 'Séries où tout l’objectif est atteint : charge, répétitions, distance et allure. Une série à 4 reps sur 5 compte 0.' },
]
export const completionMethod = (id: string | undefined): CompletionMethod => COMPLETIONS.find((c) => c.id === id)?.id ?? 'volume'

/** Grandeurs à comparer. Avec une distance, une durée plus courte veut dire plus vite : elle ne pénalise pas. */
function compared(set: SetLog): MetricKey[] {
  const keys = (['reps', 'load', 'distance', 'duration'] as const).filter((k) => (set.target[k] ?? 0) > 0)
  return keys.includes('distance') ? keys.filter((k) => k !== 'duration') : keys
}

/** Tolérance du calcul « Objectifs » : le GPS s'arrête à 9,98 km pour 10 km prévus. */
const MARGIN = 0.01

/** Ce qu'une série prévue rapporte, de 0 à 1. */
function setScore(set: SetLog, method: CompletionMethod): number {
  if (!set.done) return 0
  if (method === 'sets') return 1
  // Une valeur non saisie sur une série validée ne compte pas contre l'utilisateur.
  const ratio = (k: MetricKey) => (set.actual[k] ?? set.target[k]!) / set.target[k]!
  if (method === 'volume') return Math.min(1, compared(set).reduce((t, k) => t * ratio(k), 1))
  const margin = (k: MetricKey) => (k === 'distance' || k === 'duration' ? MARGIN : 0)
  const { distance, duration } = set.target
  // Allure visée, donnée telle quelle ou par la distance et la durée prévues.
  const pace = set.target.pace ?? (distance && duration ? duration / (distance / 1000) : undefined)
  const slow = pace && set.actual.pace ? set.actual.pace > pace * (1 + MARGIN) : false
  return compared(set).every((k) => ratio(k) >= 1 - margin(k)) && !slow ? 1 : 0
}

/** Complétion d'une séance, de 0 à 1 : moyenne des séries prévues. null = rien de prévu (séance libre). */
export function completionOf(sets: SetLog[], method: CompletionMethod): number | null {
  const planned = sets.filter((s) => !s.extra)
  if (!planned.length) return null
  return planned.reduce((t, s) => t + setScore(s, method), 0) / planned.length
}

/** Séance libre (ou course GPS) : rien n'y était prévu, donc ni « Prévu » à l'écran, ni complétion. */
export const isFree = (log: Pick<SessionLog, 'plannedSessionId'>, sets: SetLog[]) =>
  !log.plannedSessionId && sets.every((s) => s.extra || !Object.keys(s.target).length)

export const sessionCompletion = (log: SessionLog, sets: SetLog[], method: CompletionMethod): number | null =>
  isFree(log, sets) ? null : completionOf(sets, method)

/** « 100 % » seulement quand tout est fait. */
export const formatPercent = (ratio: number) => `${ratio < 1 ? Math.min(99, Math.round(ratio * 100)) : 100} %`

/* ---------- Séances faites par semaine et par mois ---------- */

export interface PlannedDay { id: string; name: string; date: string }

/** Séances du programme avec leur date réelle (les modèles de séance et de cycle n'en ont pas). */
export function plannedDays(sessions: PlannedSession[], weeks: Week[]): PlannedDay[] {
  const start = new Map(weeks.map((w) => [w.id, w.startDate]))
  return sessions.flatMap((s) => {
    const monday = s.weekId && start.get(s.weekId)
    return monday ? [{ id: s.id, name: s.name, date: addDays(monday, s.day) }] : []
  })
}

/** Une séance de la période : un carré par semaine, une part de camembert par mois. */
export interface Slot {
  id: string
  name: string
  date: string
  state: 'done' | 'missed' | 'todo'
  /** Complétion d'une séance faite ; null pour une séance libre. Une séance manquée vaut 0. */
  completion: number | null
}

export interface PeriodStats {
  scope: Scope
  start: string
  /** Séances prévues de la période, puis celles faites hors programme, par date. */
  slots: Slot[]
  /** Séances terminées dans la période, prévues ou non. */
  done: number
  /** Séances du programme datées de la période, et ce qu'elles sont devenues. */
  planned: number
  plannedDone: number
  missed: number
  left: number
  /** Moyenne des séances de `slots`, les manquées comptant 0 et celles à venir ne comptant pas ; null si rien à compter. */
  completion: number | null
}

export interface TrackingData {
  /** Séances terminées, la plus récente d'abord. */
  logs: SessionLog[]
  bySession: Map<string, SetLog[]>
  plan: PlannedDay[]
  method: CompletionMethod
  today: string
}

export function periodStats(scope: Scope, start: string, { logs, bySession, plan, method, today }: TrackingData): PeriodStats {
  const next = shiftStart({ scope, start }, 1)
  const inside = (d: { date: string }) => d.date >= start && d.date < next
  const known = new Set(plan.map((p) => p.id))
  const score = (l: SessionLog) => sessionCompletion(l, bySession.get(l.id) ?? [], method)
  const planned = plan.filter(inside).map((p): Slot => {
    // Une séance prévue est faite dès qu'elle a été terminée, même un autre jour : elle reste à sa date prévue.
    const log = logs.find((l) => l.plannedSessionId === p.id)
    return log ? { ...p, state: 'done', completion: score(log) } : p.date < today ? { ...p, state: 'missed', completion: 0 } : { ...p, state: 'todo', completion: null }
  })
  const own = logs.filter(inside)
  const others = own.filter((l) => !l.plannedSessionId || !known.has(l.plannedSessionId))
    .map((l): Slot => ({ id: l.id, name: l.name, date: l.date, state: 'done', completion: score(l) }))
  const slots = [...planned, ...others].sort((a, b) => a.date.localeCompare(b.date))
  const scores = slots.map((s) => s.completion).filter((c) => c !== null)
  const count = (state: Slot['state']) => planned.filter((s) => s.state === state).length
  return {
    scope, start, slots, done: own.length, planned: planned.length, plannedDone: count('done'), missed: count('missed'), left: count('todo'),
    completion: scores.length ? scores.reduce((t, c) => t + c, 0) / scores.length : null,
  }
}

/** Date de la première séance, faite ou prévue ; aujourd'hui s'il n'y en a pas. */
export const firstDate = ({ logs, plan, today }: TrackingData) => [...logs, ...plan].reduce((min, d) => (d.date < min ? d.date : min), today)

/** Les `count` dernières semaines, la plus récente d'abord, sans remonter avant la première séance. */
export function recentWeeks(count: number, data: TrackingData): PeriodStats[] {
  const first = mondayOf(firstDate(data))
  return Array.from({ length: count }, (_, i) => addDays(mondayOf(data.today), -7 * i))
    .filter((start) => start >= first)
    .map((start) => periodStats('week', start, data))
}

/** Mois d'une semaine : celui de son lundi. Chaque semaine n'appartient ainsi qu'à un mois, qui en a 4 ou 5. */
export const monthOfWeek = (date: string) => startOf('month', mondayOf(date))

export function weeksOfMonth(month: string, data: TrackingData): PeriodStats[] {
  const next = shiftStart({ scope: 'month', start: month }, 1)
  const out: PeriodStats[] = []
  for (let w = mondayOf(addDays(month, 6)); w < next; w = addDays(w, 7)) out.push(periodStats('week', w, data))
  return out
}
