import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { db } from '../src/db/db'
import { buildDemo } from '../src/db/demo'
import { alive, exportBackup, importBackup, remove, saveWeighIn, saveWeightRange } from '../src/db/repo'
import type { WeighIn, WeightRange } from '../src/domain/types'
import { endOf, formatGap, formatRange, goalProgress, rangeStatus, shiftStart, startOf, validRange, validWeight } from '../src/domain/weight'

beforeEach(() => db.reset())

const row = (date: string, weight: number): WeighIn => ({ id: `poids-${date}`, date, weight, updatedAt: 1, deleted: 0, dirty: 0 })

it('garde une seule pesée par jour, la dernière saisie', async () => {
  await saveWeighIn('2026-12-26', 78)
  await saveWeighIn('2026-12-26', 77.4)
  expect((await db.weighIns.toArray()).map((r) => r.weight)).toEqual([77.4])
})

it('peut ressaisir un jour supprimé', async () => {
  await saveWeighIn('2026-12-26', 78)
  await remove('weighIns', ['poids-2026-12-26'])
  expect(alive(await db.weighIns.toArray())).toHaveLength(0)
  await saveWeighIn('2026-12-26', 77)
  const [again] = await db.weighIns.toArray()
  expect(again).toMatchObject({ weight: 77, deleted: 0, dirty: 1 })
})

it('sauvegarde et restaure les pesées', async () => {
  await saveWeighIn('2026-12-26', 78)
  const backup = await exportBackup()
  await db.reset()
  await importBackup(backup)
  expect((await db.weighIns.get('poids-2026-12-26'))?.weight).toBe(78)
})

it('calcule le reste à faire, à la perte comme à la prise', () => {
  expect(goalProgress([], 75)).toBeNull()
  expect(goalProgress([row('2026-12-20', 78), row('2026-12-01', 80)], 75)).toEqual({ left: -3, reached: false })
  expect(goalProgress([row('2026-12-01', 80), row('2026-12-20', 74.8)], 75)).toEqual({ left: 0.2, reached: true })
  expect(goalProgress([row('2026-12-01', 65), row('2026-12-20', 68)], 70)).toEqual({ left: 2, reached: false })
  expect(goalProgress([row('2026-12-01', 65), row('2026-12-20', 70.5)], 70)).toEqual({ left: -0.5, reached: true })
})

it('affiche un écart signé et refuse les fautes de frappe', () => {
  expect([formatGap(-1.24), formatGap(0.8), formatGap(0.04)]).toEqual(['−1,2 kg', '+0,8 kg', '0 kg'])
  expect([undefined, 7.5, 75.5, 755].map(validWeight)).toEqual([false, false, true, false])
})

it('charge des pesées et un objectif dans la démo', async () => {
  await importBackup(JSON.stringify(buildDemo()))
  expect(await db.weighIns.count()).toBeGreaterThan(40)
  expect((await db.settings.get('settings'))?.weightGoal).toBe(75)
  expect(await db.weightRanges.count()).toBe(9)
})

it('découpe les semaines et les mois, fin d’année comprise', () => {
  expect(startOf('week', '2026-12-26')).toBe('2026-12-21')
  expect(startOf('month', '2026-12-26')).toBe('2026-12-01')
  expect(endOf({ scope: 'week', start: '2026-12-28' })).toBe('2027-01-03')
  expect(shiftStart({ scope: 'month', start: '2026-12-01' }, 1)).toBe('2027-01-01')
  expect(endOf({ scope: 'month', start: '2027-02-01' })).toBe('2027-02-28')
})

it('garde une fourchette par période, semaine et mois séparés', async () => {
  await saveWeightRange({ scope: 'month', start: '2026-06-01', min: 76, max: 78 })
  await saveWeightRange({ scope: 'week', start: '2026-06-01', min: 77, max: 78 })
  await saveWeightRange({ scope: 'week', start: '2026-06-01', min: 76.5, max: 77 })
  expect((await db.weightRanges.toArray()).map((r) => [r.scope, r.min, r.max])).toEqual([['month', 76, 78], ['week', 76.5, 77]])
})

it('compare la dernière pesée de la période à la fourchette', () => {
  const range: WeightRange = { id: 'r', scope: 'week', start: '2026-12-21', min: 76, max: 77, updatedAt: 1, deleted: 0, dirty: 0 }
  const gap = (...rows: WeighIn[]) => rangeStatus(rows, range)?.gap
  expect(gap(row('2026-12-20', 76.5), row('2026-12-28', 76.5))).toBeUndefined()
  expect(gap(row('2026-12-21', 80), row('2026-12-27', 77))).toBe(0)
  expect(gap(row('2026-12-22', 77.4))).toBe(0.4)
  expect(gap(row('2026-12-22', 75.7))).toBe(-0.3)
})

it('affiche et contrôle les bornes', () => {
  expect([formatRange({ min: 76, max: 77.5 }), formatRange({ min: 76, max: 76 })]).toEqual(['76 à 77,5 kg', '76 kg'])
  expect([validRange(76, 77), validRange(77, 76), validRange(76, undefined), validRange(7, 77)]).toEqual([true, false, false, false])
})
