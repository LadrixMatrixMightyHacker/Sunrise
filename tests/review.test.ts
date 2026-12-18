import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { db } from '../src/db/db'
import { patch } from '../src/db/repo'
import { LIBRARY_VERSION, seedExercises } from '../src/db/seed'
import { doneLabel } from '../src/domain/metrics'

beforeEach(() => db.reset())

it('accorde « série réalisée » avec le nombre réalisé', () => {
  expect(doneLabel(1, 1)).toBe('1 série réalisée sur 1')
  expect(doneLabel(0, 3)).toBe('0 série réalisée sur 3')
  expect(doneLabel(3, 5)).toBe('3 séries réalisées sur 5')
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
