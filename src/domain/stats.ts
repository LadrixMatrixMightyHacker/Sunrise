import { addDays, mondayOf } from './dates'
import { estimateOneRm } from './oneRm'
import type { MetricKey, SetLog } from './types'

export interface Point {
  date: string
  value: number
  /** Série à l'origine du point. */
  set: SetLog
}

/** Meilleure valeur par jour. `better` vaut « max » par défaut ; « min » pour une allure. */
export function bestPerDay(sets: SetLog[], pick: (s: SetLog) => number | null | undefined, better: 'max' | 'min' = 'max'): Point[] {
  const byDay = new Map<string, Point>()
  for (const set of sets) {
    if (!set.done) continue
    const value = pick(set)
    if (value === null || value === undefined || value <= 0) continue
    const current = byDay.get(set.date)
    if (!current || (better === 'max' ? value > current.value : value < current.value)) byDay.set(set.date, { date: set.date, value, set })
  }
  return [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date))
}

export const bestOf = (points: Point[], better: 'max' | 'min' = 'max'): Point | null =>
  points.reduce<Point | null>((best, p) => (!best || (better === 'max' ? p.value > best.value : p.value < best.value) ? p : best), null)

/** 1RM estimé : seulement sur les séries d'une séance test (demande du 26/12). Ailleurs, on ne force pas au maximum. */
export const setOneRm = (formula: string) => (s: SetLog) => (s.test ? estimateOneRm(s.actual.load, s.actual.reps, formula) : null)

export interface RecordEntry {
  id: string
  label: string
  metric: MetricKey
  point: Point
}

/** Records personnels d'un exercice, selon les champs réellement renseignés. */
export function personalRecords(sets: SetLog[], formula: string): RecordEntry[] {
  const defs: { id: string; label: string; metric: MetricKey; better?: 'min'; pick: (s: SetLog) => number | null | undefined }[] = [
    { id: 'tested', label: 'Max testé', metric: 'load', pick: (s) => (s.test ? s.actual.load : null) },
    { id: 'load', label: 'Charge max', metric: 'load', pick: (s) => s.actual.load },
    { id: 'e1rm', label: '1RM estimé', metric: 'load', pick: setOneRm(formula) },
    { id: 'reps', label: 'Répétitions max', metric: 'reps', pick: (s) => s.actual.reps },
    { id: 'distance', label: 'Plus longue distance', metric: 'distance', pick: (s) => s.actual.distance },
    { id: 'duration', label: 'Plus longue durée', metric: 'duration', pick: (s) => s.actual.duration },
    { id: 'pace', label: 'Meilleure allure', metric: 'pace', better: 'min', pick: (s) => s.actual.pace },
  ]
  return defs.flatMap(({ id, label, metric, better, pick }) => {
    const point = bestOf(bestPerDay(sets, pick, better), better)
    return point ? [{ id, label, metric, point }] : []
  })
}

export type VolumeKey = 'tonnage' | 'duration' | 'distance' | 'sets'
export const VOLUMES: Record<VolumeKey, { label: string; of: (s: SetLog) => number }> = {
  tonnage: { label: 'Tonnage', of: (s) => (s.actual.load ?? 0) * (s.actual.reps ?? 0) },
  duration: { label: 'Durée', of: (s) => s.actual.duration ?? 0 },
  distance: { label: 'Distance', of: (s) => s.actual.distance ?? 0 },
  sets: { label: 'Séries', of: () => 1 },
}

/** Volume par semaine (lundi), semaines vides comprises, jusqu'à `until`. */
export function weeklyVolume(sets: SetLog[], key: VolumeKey, until: string): { week: string; value: number }[] {
  const done = sets.filter((s) => s.done)
  if (!done.length) return []
  const totals = new Map<string, number>()
  for (const s of done) {
    const week = mondayOf(s.date)
    totals.set(week, (totals.get(week) ?? 0) + VOLUMES[key].of(s))
  }
  const weeks = [...totals.keys()].sort()
  const last = [weeks.at(-1)!, mondayOf(until)].sort().at(-1)!
  const out: { week: string; value: number }[] = []
  for (let w = weeks[0]!; w <= last; w = addDays(w, 7)) out.push({ week: w, value: totals.get(w) ?? 0 })
  return out
}
/** Totaux d'une séance : distance en mètres, allure moyenne des séries chronométrées (s/km), tonnage. */
export function sessionTotals(sets: SetLog[]) {
  const done = sets.filter((s) => s.done)
  const timed = done.filter((s) => s.actual.distance && s.actual.duration)
  const timedDistance = timed.reduce((t, s) => t + s.actual.distance!, 0)
  return {
    done,
    distance: done.reduce((t, s) => t + (s.actual.distance ?? 0), 0),
    pace: timedDistance > 0 ? Math.round((timed.reduce((t, s) => t + s.actual.duration!, 0) / timedDistance) * 1000) : null,
    tonnage: done.reduce((t, s) => t + VOLUMES.tonnage.of(s), 0),
  }
}

/** Dernière série réalisée de chaque exercice. */
export function lastSets(sets: SetLog[]): Map<string, SetLog> {
  const last = new Map<string, SetLog>()
  for (const s of sets) {
    const l = last.get(s.exerciseId)
    if (!l || s.date > l.date || (s.date === l.date && (s.doneAt ?? 0) > (l.doneAt ?? 0))) last.set(s.exerciseId, s)
  }
  return last
}
