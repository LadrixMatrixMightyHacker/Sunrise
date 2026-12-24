import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { db } from '../src/db/db'
import { addDeload, addLogSet, tidyLooseWeeks, copySession, copyMesocycle, createMesocycle, deleteMesocycle, duplicateWeek, emptyWeeksAfter, newItem, sessionsOf, shiftMesocycle, startSession, weeksOf } from '../src/db/program'
import { alive, create, exportBackup, importBackup, patch } from '../src/db/repo'

beforeEach(() => db.reset())

const plan = async () => {
  const meso = await createMesocycle('Force', '', '2026-12-16', 2)
  const [week] = await weeksOf(meso.id)
  const item = newItem((await db.exercises.get('ex-squat'))!)
  item.sets.forEach((s) => (s.target = { reps: 5, load: 100 }))
  const session = await create('plannedSessions', { weekId: week!.id, name: 'Jambes', day: 0, order: 1, note: '', items: [item] })
  return { meso, week: week!, session }
}

it('crée des semaines consécutives à partir du lundi', async () => {
  const { meso } = await plan()
  expect((await weeksOf(meso.id)).map((w) => w.startDate)).toEqual(['2026-12-14', '2026-12-21'])
})

it('duplique une semaine en ajustant les charges, sans toucher à l’original', async () => {
  const { week, session } = await plan()
  const copy = (await duplicateWeek(week.id, 2.5))!
  expect(copy.startDate).toBe('2026-12-28')
  const [copied] = await sessionsOf(copy.id)
  expect(copied!.items[0]!.sets[0]!.target).toEqual({ reps: 5, load: 102.5 })
  expect(copied!.items[0]!.id).not.toBe(session.items[0]!.id)
  expect((await db.plannedSessions.get(session.id))!.items[0]!.sets[0]!.target.load).toBe(100)
})

it('remplit une semaine vide existante du mésocycle', async () => {
  const { meso, week } = await plan()
  const [empty] = await emptyWeeksAfter(week)
  expect(empty!.name).toBe('Semaine 2')
  await duplicateWeek(week.id, 0, empty!.id)
  expect(await sessionsOf(empty!.id)).toHaveLength(1)
  expect(await weeksOf(meso.id)).toHaveLength(2)
  expect(await emptyWeeksAfter(week)).toHaveLength(0)
})

it('enregistre une séance comme modèle', async () => {
  const { session } = await plan()
  expect((await copySession(session, null, 0)).weekId).toBeNull()
})

it('décale tout le mésocycle', async () => {
  const { meso } = await plan()
  await shiftMesocycle(meso.id, '2027-01-07')
  expect((await weeksOf(meso.id)).map((w) => w.startDate)).toEqual(['2027-01-04', '2027-01-11'])
})

it('fige le prévu au démarrage', async () => {
  const { session } = await plan()
  const log = await startSession(session)
  await patch('plannedSessions', session.id, { items: [] })
  const sets = await db.setLogs.where('sessionLogId').equals(log.id).toArray()
  expect(sets).toHaveLength(3)
  expect(sets[0]!.target).toEqual({ reps: 5, load: 100 })
  await addLogSet(log, log.items[0]!)
  const extra = (await db.setLogs.where('sessionLogId').equals(log.id).toArray()).find((s) => s.extra)
  expect(extra!.index).toBe(3)
})

it('supprime un mésocycle en gardant les séances réalisées', async () => {
  const { meso, session } = await plan()
  await startSession(session)
  await deleteMesocycle(meso.id)
  expect(alive(await db.weeks.toArray())).toHaveLength(0)
  expect(alive(await db.plannedSessions.toArray())).toHaveLength(0)
  expect(alive(await db.sessionLogs.toArray())).toHaveLength(1)
})

it('restaure une sauvegarde et refuse un fichier étranger', async () => {
  const { meso } = await plan()
  const file = await exportBackup()
  await db.reset()
  expect(await importBackup(file)).toBeGreaterThan(0)
  expect((await db.mesocycles.get(meso.id))!.name).toBe('Force')
  await expect(importBackup('{"app":"autre"}')).rejects.toThrow()
})
it('enregistre un cycle comme modèle, puis en crée un nouveau cycle daté', async () => {
  const { meso, session } = await plan()
  const model = (await copyMesocycle(meso.id, 'Modèle force'))!
  expect(model.template).toBe(true)
  const modelWeeks = await weeksOf(model.id)
  expect(modelWeeks.map((w) => w.startDate)).toEqual(['2001-01-01', '2001-01-08'])
  const [copied] = await sessionsOf(modelWeeks[0]!.id)
  expect(copied!.items[0]!.sets[0]!.target).toEqual({ reps: 5, load: 100 })
  expect(copied!.items[0]!.id).not.toBe(session.items[0]!.id)

  const again = (await copyMesocycle(model.id, 'Force 2', '2027-01-06'))!
  expect(again.template).toBeUndefined()
  expect((await weeksOf(again.id)).map((w) => w.startDate)).toEqual(['2027-01-04', '2027-01-11'])
  expect(await sessionsOf((await weeksOf(again.id))[0]!.id)).toHaveLength(1)
})

it('insère une décharge dans un cycle et range les anciennes semaines hors cycle', async () => {
  const meso = await createMesocycle('Bloc', '', '2026-01-05', 3)
  const [w1] = await weeksOf(meso.id)
  const deload = await addDeload(meso.id, w1!.id)
  const weeks = await weeksOf(meso.id)
  expect(weeks.map((w) => [w.name, w.startDate, !!w.deload])).toEqual([
    ['Semaine 1', '2026-01-05', false], ['Décharge', '2026-01-12', true], ['Semaine 2', '2026-01-19', false], ['Semaine 3', '2026-01-26', false],
  ])
  expect(deload.mesocycleId).toBe(meso.id)
  // Une ancienne semaine hors cycle, juste après le cycle, avec une séance : elle rejoint le cycle.
  const loose = await create('weeks', { mesocycleId: null, name: 'Semaine de décharge', startDate: '2026-02-02' })
  await create('plannedSessions', { weekId: loose.id, name: 'Footing', day: 0, order: 0, note: '', items: [] })
  const far = await create('weeks', { mesocycleId: null, name: 'Isolée', startDate: '2026-06-01' })
  await tidyLooseWeeks()
  expect((await db.weeks.get(loose.id))).toMatchObject({ mesocycleId: meso.id, deload: true })
  expect((await db.weeks.get(far.id))?.mesocycleId).toBeNull()
  expect(await sessionsOf(loose.id)).toHaveLength(1)
})
