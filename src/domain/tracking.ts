import { addDays, capitalize, fmtShort } from './dates'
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

/** « 100 % » seulement quand tout est fait. */
export const formatPercent = (ratio: number) => `${ratio < 1 ? Math.min(99, Math.round(ratio * 100)) : 100} %`

/* ---------- Séances faites par semaine et par mois ---------- */

export interface PlannedDay { id: string; date: string }

/** Séances du programme avec leur date réelle (les modèles de séance et de cycle n'en ont pas). */
export function plannedDays(sessions: PlannedSession[], weeks: Week[]): PlannedDay[] {
  const start = new Map(weeks.map((w) => [w.id, w.startDate]))
  return sessions.flatMap((s) => {
    const monday = s.weekId && start.get(s.weekId)
    return monday ? [{ id: s.id, date: addDays(monday, s.day) }] : []
  })
}

export interface PeriodStats {
  scope: Scope
  start: string
  /** Séances terminées dans la période, prévues ou non. */
  done: number
  /** Séances du programme datées de la période, et ce qu'elles sont devenues. */
  planned: number
  plannedDone: number
  missed: number
  left: number
  /** Complétion moyenne des séances faites qui avaient un prévu, une séance manquée comptant 0 ; null s'il n'y en a pas. */
  completion: number | null
}

interface Data {
  /** Séances terminées. */
  logs: SessionLog[]
  bySession: Map<string, SetLog[]>
  plan: PlannedDay[]
  method: CompletionMethod
  today: string
}

export function periodStats(scope: Scope, start: string, { logs, bySession, plan, method, today }: Data): PeriodStats {
  const next = shiftStart({ scope, start }, 1)
  const inside = (d: { date: string }) => d.date >= start && d.date < next
  const own = logs.filter(inside)
  const planned = plan.filter(inside)
  // Une séance prévue est faite dès qu'elle a été terminée, même un autre jour.
  const finished = new Set(logs.map((l) => l.plannedSessionId))
  const open = planned.filter((p) => !finished.has(p.id))
  const missed = open.filter((p) => p.date < today).length
  const scores = own.map((l) => completionOf(bySession.get(l.id) ?? [], method)).filter((c) => c !== null)
  const counted = scores.length + missed
  return {
    scope, start, done: own.length, planned: planned.length, plannedDone: planned.length - open.length, missed, left: open.length - missed,
    completion: counted ? scores.reduce((t, c) => t + c, 0) / counted : null,
  }
}

/** Les `count` dernières périodes, la plus récente d'abord, sans remonter avant la première séance. */
export function recentPeriods(scope: Scope, count: number, data: Data): PeriodStats[] {
  const current = startOf(scope, data.today)
  const first = [...data.logs, ...data.plan].reduce((min, d) => (d.date < min ? d.date : min), data.today)
  return Array.from({ length: count }, (_, i) => shiftStart({ scope, start: current }, -i))
    .filter((start) => start >= startOf(scope, first))
    .map((start) => periodStats(scope, start, data))
}

const monthName = new Intl.DateTimeFormat('fr-FR', { month: 'long' })
export const periodLabel = ({ scope, start }: Pick<PeriodStats, 'scope' | 'start'>) =>
  scope === 'week' ? fmtShort(start) : capitalize(monthName.format(new Date(Number(start.slice(0, 4)), Number(start.slice(5, 7)) - 1, 1)))
