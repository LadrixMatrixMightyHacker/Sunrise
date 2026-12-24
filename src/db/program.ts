import { addDays, isoDate, mondayOf } from '../domain/dates'
import type { Exercise, PlannedItem, PlannedSession, SessionLog, Values, Week } from '../domain/types'
import { db } from './db'
import { alive, create, createMany, patch, remove, uid } from './repo'

/** Opérations de programmation et démarrage de séance. */

const copyItems = (items: PlannedItem[], factor = 1): PlannedItem[] =>
  items.map((item) => ({
    ...item,
    id: uid(),
    fields: [...item.fields],
    sets: item.sets.map((s) => ({ id: uid(), target: scaleLoad(s.target, factor) })),
  }))

/** Ajuste la charge prévue, arrondie au demi-kilo. */
function scaleLoad(target: Values, factor: number): Values {
  if (target.load === undefined || factor === 1) return { ...target }
  return { ...target, load: Math.round(target.load * factor * 2) / 2 }
}

export function newItem(exercise: Exercise): PlannedItem {
  const strength = exercise.metrics.includes('reps')
  return {
    id: uid(),
    exerciseId: exercise.id,
    fields: strength ? ['sets', ...exercise.metrics, 'rest'] : [...exercise.metrics],
    rest: strength ? 90 : null,
    note: '',
    sets: Array.from({ length: strength ? 3 : 1 }, () => ({ id: uid(), target: {} })),
  }
}

export async function weeksOf(mesocycleId: string | null) {
  const weeks = alive(await db.weeks.toArray()).filter((w) => w.mesocycleId === mesocycleId)
  return weeks.sort((a, b) => a.startDate.localeCompare(b.startDate))
}

export async function addWeek(mesocycleId: string | null, name?: string) {
  const weeks = await weeksOf(mesocycleId)
  const last = weeks.at(-1)
  const startDate = last && mesocycleId ? addDays(last.startDate, 7) : mondayOf(isoDate())
  return create('weeks', { mesocycleId, name: name ?? `Semaine ${weeks.filter((w) => !w.deload).length + 1}`, startDate })
}

export async function createMesocycle(name: string, goal: string, startDate: string, count: number) {
  const meso = await create('mesocycles', { name, goal })
  const monday = mondayOf(startDate)
  await createMany('weeks', Array.from({ length: count }, (_, i) => ({ mesocycleId: meso.id, name: `Semaine ${i + 1}`, startDate: addDays(monday, i * 7) })))
  return meso
}

/**
 * Insère une semaine de décharge dans un cycle, juste après `afterId` (par défaut à la fin). Les
 * semaines suivantes du cycle sont repoussées d'une semaine.
 */
export async function addDeload(mesocycleId: string, afterId?: string) {
  const weeks = await weeksOf(mesocycleId)
  const after = weeks.find((w) => w.id === afterId) ?? weeks.at(-1)
  const startDate = after ? addDays(after.startDate, 7) : mondayOf(isoDate())
  for (const w of weeks) if (w.startDate >= startDate) await patch('weeks', w.id, { startDate: addDays(w.startDate, 7) })
  return create('weeks', { mesocycleId, name: 'Décharge', startDate, deload: true })
}

/**
 * Les semaines hors cycle n'existent plus (review du 24/12) : celles d'avant sont rangées dans le
 * cycle le plus proche (au plus 2 semaines d'écart). Leurs séances suivent, rien n'est perdu.
 * Une semaine qu'aucun cycle ne touche reste à ranger à la main, dans Planning.
 */
export async function tidyLooseWeeks() {
  const loose = await weeksOf(null)
  if (!loose.length) return
  const mesos = alive(await db.mesocycles.toArray()).filter((m) => !m.template)
  const spans = (await Promise.all(mesos.map(async (m) => {
    const ws = await weeksOf(m.id)
    return ws.length ? { id: m.id, start: ws[0]!.startDate, end: ws.at(-1)!.startDate } : null
  }))).filter((s) => s !== null)
  const gap = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / (7 * 86400000)
  for (const w of loose) {
    const best = spans
      .map((s) => ({ id: s.id, d: w.startDate < s.start ? gap(w.startDate, s.start) : w.startDate > s.end ? gap(w.startDate, s.end) : 0 }))
      .sort((a, b) => a.d - b.d)[0]
    if (!best || best.d > 2) continue
    await patch('weeks', w.id, { mesocycleId: best.id, ...(/d[ée]charge/i.test(w.name) ? { deload: true } : {}) })
  }
}

/** Range une semaine dans un cycle. */
export const moveWeekToCycle = (weekId: string, mesocycleId: string) => patch('weeks', weekId, { mesocycleId })

/** Décale toutes les semaines pour que la première commence à la date donnée. */
export async function shiftMesocycle(mesocycleId: string, startDate: string) {
  const weeks = await weeksOf(mesocycleId)
  if (!weeks.length) return
  const delta = Math.round((Date.parse(mondayOf(startDate)) - Date.parse(weeks[0]!.startDate)) / 86400000)
  for (const w of weeks) await patch('weeks', w.id, { startDate: addDays(w.startDate, delta) })
}

export async function sessionsOf(weekId: string) {
  const rows = alive(await db.plannedSessions.where('weekId').equals(weekId).toArray())
  return rows.sort((a, b) => a.day - b.day || a.order - b.order)
}

/** Semaines encore vides qui suivent celle-ci dans le même cycle (ou hors cycle). */
export async function emptyWeeksAfter(week: Week): Promise<Week[]> {
  const out: Week[] = []
  for (const w of await weeksOf(week.mesocycleId)) {
    if (w.startDate > week.startDate && !(await sessionsOf(w.id)).length) out.push(w)
  }
  return out
}

/** Copie les séances dans `targetId`, ou dans une nouvelle semaine ajoutée à la fin. */
export async function duplicateWeek(weekId: string, percent = 0, targetId?: string) {
  const week = await db.weeks.get(weekId)
  if (!week) return
  const siblings = await weeksOf(week.mesocycleId)
  const last = siblings.at(-1) ?? week
  const copy = (targetId ? await db.weeks.get(targetId) : undefined) ?? (await create('weeks', {
    mesocycleId: week.mesocycleId,
    name: `Semaine ${siblings.filter((w) => !w.deload).length + 1}`,
    startDate: addDays(last.startDate, 7),
  }))
  const sessions = await sessionsOf(weekId)
  await createMany('plannedSessions', sessions.map((s) => ({
    weekId: copy.id, name: s.name, day: s.day, order: s.order, note: s.note, items: copyItems(s.items, 1 + percent / 100), ...(s.test ? { test: true } : {}), ...(s.deload ? { deload: true } : {}),
  })))
  return copy
}

/** Copie une séance ou un modèle vers une semaine, ou vers les modèles si weekId vaut null. */
export async function copySession(source: PlannedSession, weekId: string | null, day: number) {
  return create('plannedSessions', { weekId, name: source.name, day, order: Date.now(), note: source.note, items: copyItems(source.items), ...(source.test ? { test: true } : {}), ...(source.deload ? { deload: true } : {}) })
}

export type SessionKind = 'normal' | 'test' | 'deload'
export const sessionKind = (s: { test?: boolean; deload?: boolean }): SessionKind => (s.test ? 'test' : s.deload ? 'deload' : 'normal')
export const KIND_OPTIONS: { value: SessionKind; label: string }[] = [{ value: 'normal', label: 'Entraînement' }, { value: 'test', label: 'Test' }, { value: 'deload', label: 'Décharge' }]
export const kindFlags = (kind: SessionKind) => ({ test: kind === 'test', deload: kind === 'deload' })

export const addSession = (weekId: string | null, day: number, name: string, kind: SessionKind = 'normal') =>
  create('plannedSessions', { weekId, name, day, order: Date.now(), note: '', items: [], ...(kind === 'normal' ? {} : kindFlags(kind)) })

export async function deleteWeek(weekId: string) {
  await remove('plannedSessions', (await sessionsOf(weekId)).map((s) => s.id))
  await remove('weeks', [weekId])
}

/** Les semaines d'un modèle de cycle commencent ce lundi-là : jamais « cette semaine », donc jamais dans Séance. */
export const TEMPLATE_MONDAY = '2001-01-01'
export const isTemplateWeek = (w: Week) => w.startDate < '2002-01-01'

/**
 * Copie un cycle (ou un modèle) avec ses semaines et ses séances prévues.
 * `startDate` absent : la copie est un modèle, sans dates réelles.
 */
export async function copyMesocycle(sourceId: string, name: string, startDate?: string) {
  const source = await db.mesocycles.get(sourceId)
  if (!source) return
  const meso = await create('mesocycles', { name, goal: source.goal, ...(startDate ? {} : { template: true }) })
  const monday = startDate ? mondayOf(startDate) : TEMPLATE_MONDAY
  for (const [i, w] of (await weeksOf(sourceId)).entries()) {
    const week = await create('weeks', { mesocycleId: meso.id, name: w.name, startDate: addDays(monday, i * 7) })
    await createMany('plannedSessions', (await sessionsOf(w.id)).map((s) => ({
      weekId: week.id, name: s.name, day: s.day, order: s.order, note: s.note, items: copyItems(s.items),
    })))
  }
  return meso
}

export async function deleteMesocycle(id: string) {
  for (const w of await weeksOf(id)) await deleteWeek(w.id)
  await remove('mesocycles', [id])
}

/* ---------- Séance réelle ---------- */

const setDraft = (log: SessionLog, item: PlannedItem, index: number, target: Values, extra: boolean) => ({
  sessionLogId: log.id, itemId: item.id, exerciseId: item.exerciseId, index, date: log.date, target, actual: {}, done: false, doneAt: null, extra,
  ...(log.test ? { test: true } : {}),
})

/** Démarre une séance prévue, un modèle, une séance libre (sans argument) ou une séance test. */
export async function startSession(planned?: PlannedSession, test = planned?.test ?? false): Promise<SessionLog> {
  const log = await create('sessionLogs', {
    plannedSessionId: planned?.weekId ? planned.id : null,
    name: planned?.name ?? (test ? 'Séance test' : 'Séance libre'),
    ...(test ? { test: true } : {}),
    date: isoDate(),
    startedAt: Date.now(),
    finishedAt: null,
    items: structuredClone(planned?.items ?? []),
  })
  await createMany('setLogs', log.items.flatMap((item) => item.sets.map((s, i) => setDraft(log, item, i, { ...s.target }, false))))
  return log
}

/** Ajoute un exercice hors programme pendant la séance : une série, sans valeur prévue. */
export async function addLogItem(log: SessionLog, exercise: Exercise) {
  const item: PlannedItem = { id: uid(), exerciseId: exercise.id, fields: [...exercise.metrics], rest: null, note: '', sets: [] }
  await patch('sessionLogs', log.id, (row) => ({ items: [...row.items, item] }))
  await addLogSet(log, item)
}

export async function addLogSet(log: SessionLog, item: PlannedItem) {
  const sets = alive(await db.setLogs.where('sessionLogId').equals(log.id).toArray()).filter((s) => s.itemId === item.id)
  const index = Math.max(-1, ...sets.map((s) => s.index)) + 1
  await create('setLogs', setDraft(log, item, index, {}, true))
}

export async function deleteLog(id: string) {
  await remove('setLogs', (await db.setLogs.where('sessionLogId').equals(id).toArray()).map((s) => s.id))
  await remove('sessionLogs', [id])
}