import { expect, it } from 'vitest'
import { completionMethod, completionOf, formatPercent, isFree, monthOfWeek, periodStats, plannedDays, recentWeeks, weeksOfMonth } from '../src/domain/tracking'
import type { PlannedSession, SessionLog, SetLog, Values, Week } from '../src/domain/types'

const base = { updatedAt: 1, deleted: 0, dirty: 0 } as const
let n = 0
const set = (target: Values, actual: Values | null, more: Partial<SetLog> = {}): SetLog => ({
  ...base, id: `s${n++}`, sessionLogId: 'l', itemId: 'i', exerciseId: 'e', index: n, date: '2026-12-21', target, actual: actual ?? {}, done: !!actual, doneAt: actual ? 1 : null, extra: false, ...more,
})
const log = (id: string, date: string, plannedSessionId: string | null = null): SessionLog => ({ ...base, id, date, plannedSessionId, name: id, startedAt: 1, finishedAt: 2, items: [] })
const all = (sets: SetLog[]) => (['volume', 'sets', 'strict'] as const).map((m) => completionOf(sets, m))

it('compare une série de force selon les trois calculs', () => {
  const t = { reps: 5, load: 100 }
  expect(all([set(t, t), set(t, { reps: 4, load: 100 }), set(t, null), set(t, { reps: 6, load: 105 })])).toEqual([0.7, 0.75, 0.5])
})

it('ne compte pas les séries en plus, ni les séances sans prévu', () => {
  expect(all([set({ reps: 5 }, { reps: 5 }), set({}, { reps: 5 }, { extra: true })])).toEqual([1, 1, 1])
  expect(all([set({}, { reps: 5 }, { extra: true })])).toEqual([null, null, null])
  // Série prévue sans chiffre : validée = faite.
  expect(all([set({}, { reps: 8 }), set({}, null)])).toEqual([0.5, 0.5, 0.5])
})

it('ne pénalise pas une course plus rapide que prévu', () => {
  const t = { distance: 10000, duration: 3000, pace: 300 }
  expect(all([set(t, { distance: 10000, duration: 2800, pace: 280 })])).toEqual([1, 1, 1])
  expect(all([set(t, { distance: 9980, duration: 2994, pace: 300 })])[2]).toBe(1)
  expect(all([set(t, { distance: 10000, duration: 3300, pace: 330 })])).toEqual([1, 1, 0])
  expect(all([set({ distance: 10000, duration: 3000 }, { distance: 10000, duration: 3300, pace: 330 })])[2]).toBe(0)
  expect(all([set(t, { distance: 5000, duration: 1500, pace: 300 })])).toEqual([0.5, 1, 0])
})

it('n’affiche 100 % que si tout est fait', () => {
  expect([formatPercent(0.997), formatPercent(1), formatPercent(0)]).toEqual(['99 %', '100 %', '0 %'])
  expect(completionMethod(undefined)).toBe('volume')
  expect(completionMethod('inconnu')).toBe('volume')
})

const weeks = [{ ...base, id: 'w1', mesocycleId: null, name: '', startDate: '2026-12-21' }, { ...base, id: 'w2', mesocycleId: null, name: '', startDate: '2026-12-28' }] satisfies Week[]
const planned = (id: string, weekId: string | null, day: number): PlannedSession => ({ ...base, id, weekId, name: id, day, order: 0, note: '', items: [] })
const plan = plannedDays([planned('a', 'w1', 0), planned('b', 'w1', 2), planned('c', 'w1', 5), planned('d', 'w1', 6), planned('e', 'w2', 3), planned('f', 'w2', 4), planned('modele', null, 0), planned('orphelin', 'supprimee', 0)], weeks)

it('compte séances faites, manquées et à venir', () => {
  expect(plan.map((p) => p.date)).toEqual(['2026-12-21', '2026-12-23', '2026-12-26', '2026-12-27', '2026-12-31', '2027-01-01'])
  const data = { logs: [log('1', '2026-12-22', 'a'), log('2', '2026-12-24'), log('3', '2026-11-02')], bySession: new Map([['1', [set({ reps: 10 }, { reps: 5 })]]]), plan, method: 'volume' as const, today: '2026-12-26' }
  // La séance du jour, pas encore faite, est à venir et non manquée.
  expect(periodStats('week', '2026-12-21', data)).toMatchObject({ scope: 'week', start: '2026-12-21', done: 2, planned: 4, plannedDone: 1, missed: 1, left: 2, completion: 0.25 })
  expect(periodStats('month', '2026-12-01', data)).toMatchObject({ done: 2, planned: 5, left: 3 })
  // Que des séances manquées : 0 %. Rien de passé : pas de complétion, et les séances à venir ne la font pas baisser.
  expect(periodStats('week', '2026-12-21', { ...data, logs: [] }).completion).toBe(0)
  expect(periodStats('week', '2026-12-28', data)).toMatchObject({ left: 2, completion: null })
  expect(recentWeeks(3, data).map((p) => p.start)).toEqual(['2026-12-21', '2026-12-14', '2026-12-07'])
  // Un carré par séance prévue, plus la séance libre, dans l'ordre des dates prévues.
  expect(periodStats('week', '2026-12-21', data).slots.map((s) => [s.id, s.state, s.completion])).toEqual([['a', 'done', 0.5], ['b', 'missed', 0], ['2', 'done', null], ['c', 'todo', null], ['d', 'todo', null]])
})

it('garde une séance rattrapée dans sa semaine prévue', () => {
  const data = { logs: [log('1', '2026-12-29', 'b')], bySession: new Map([['1', [set({ reps: 10 }, { reps: 10 })]]]), plan, method: 'volume' as const, today: '2026-12-30' }
  expect(periodStats('week', '2026-12-21', data)).toMatchObject({ done: 0, planned: 4, plannedDone: 1, missed: 3, completion: 0.25 })
  expect(periodStats('week', '2026-12-28', data)).toMatchObject({ done: 1, planned: 2, left: 2, completion: null })
})

it('range chaque semaine dans un seul mois, de 4 ou 5 semaines', () => {
  const data = { logs: [], bySession: new Map(), plan, method: 'volume' as const, today: '2027-01-01' }
  expect(weeksOfMonth('2026-12-01', data).map((w) => w.start)).toEqual(['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28'])
  expect(weeksOfMonth('2026-11-01', data)).toHaveLength(5)
  expect(weeksOfMonth('2026-06-01', data)[0]!.start).toBe('2026-06-01')
  expect(monthOfWeek('2027-01-01')).toBe('2026-12-01')
})

it('reconnaît une séance libre', () => {
  expect(isFree({ plannedSessionId: null }, [set({}, { reps: 5 }, { extra: true })])).toBe(true)
  // Course GPS : série non « en plus », mais sans prévu.
  expect(isFree({ plannedSessionId: null }, [set({}, { distance: 5000 })])).toBe(true)
  expect(isFree({ plannedSessionId: null }, [set({ reps: 5 }, null)])).toBe(false)
  expect(isFree({ plannedSessionId: 'a' }, [set({}, null)])).toBe(false)
})
