import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { db } from '../src/db/db'
import { buildDemo } from '../src/db/demo'
import { alive, exportBackup, importBackup, remove, saveWeighIn } from '../src/db/repo'
import type { WeighIn } from '../src/domain/types'
import { formatGap, goalProgress, validWeight } from '../src/domain/weight'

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
})
