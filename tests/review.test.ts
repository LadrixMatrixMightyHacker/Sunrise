import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { db } from '../src/db/db'
import { patch } from '../src/db/repo'
import { LIBRARY_VERSION, seedExercises } from '../src/db/seed'
import { sessionTotals } from '../src/domain/stats'
import type { SetLog } from '../src/domain/types'

beforeEach(() => db.reset())

it('résume une séance : distance, allure moyenne et tonnage des séries réalisées seulement', () => {
  const set = (actual: SetLog['actual'], done = true) => ({ actual, done }) as SetLog
  const run = sessionTotals([set({ distance: 1000, duration: 300 }), set({ distance: 3000, duration: 1020 }), set({ distance: 500 }), set({ distance: 9000 }, false)])
  expect(run.distance).toBe(4500)
  expect(run.pace).toBe(330)
  const force = sessionTotals([set({ reps: 5, load: 100 }), set({ reps: 5, load: 110 }, false)])
  expect(force.done).toHaveLength(1)
  expect(force.tonnage).toBe(500)
  expect(force.pace).toBeNull()
})

it('livre une bibliothèque figée', async () => {
  const squat = await db.exercises.get('ex-squat')
  expect(squat?.builtin).toBe(1)
  expect(squat?.locked).toBe(1)
  expect((await db.categories.get('cat-force'))?.locked).toBe(1)
})

it('réécrit la bibliothèque quand sa version augmente, et retire les lignes disparues', async () => {
  await patch('exercises', 'ex-squat', { name: 'Modifié à la main' })
  await db.exercises.put({ ...seedExercises[0]!, id: 'ex-retire' })
  await db.meta.put({ key: 'libraryVersion', value: LIBRARY_VERSION - 1 })
  await db.refreshLibrary()
  expect((await db.exercises.get('ex-squat'))?.name).toBe('Squat barre')
  expect((await db.exercises.get('ex-retire'))?.deleted).toBe(1)
  expect((await db.meta.get('libraryVersion'))?.value).toBe(LIBRARY_VERSION)
})

it('ne touche pas aux exercices créés par l’utilisateur', async () => {
  await db.exercises.put({ ...seedExercises[0]!, id: 'perso', builtin: 0, locked: 0, name: 'Squat bulgare', updatedAt: Date.now() })
  await db.meta.put({ key: 'libraryVersion', value: 0 })
  await db.refreshLibrary()
  expect((await db.exercises.get('perso'))?.deleted).toBe(0)
})
