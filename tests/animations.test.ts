import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { importAnimations } from '../src/db/animations'
import { db } from '../src/db/db'
import { exportBackup } from '../src/db/repo'
import { seedExercises } from '../src/db/seed'
// @ts-expect-error script Node sans types
import { SOURCES } from '../scripts/animations.mjs'

const file = (animations: Record<string, unknown>) => JSON.stringify({ app: 'sunrise-animations', version: 1, animations })
const gif = 'data:image/gif;base64,R0lGODlh'
beforeEach(() => db.animations.clear())

it('importe les animations, remplace les précédentes et les laisse hors de la sauvegarde', async () => {
  expect(await importAnimations(file({ 'ex-squat': gif, 'ex-bench': gif }))).toBe(2)
  expect(await importAnimations(file({ 'ex-row': gif }))).toBe(1)
  expect((await db.animations.toArray()).map((a) => a.exerciseId)).toEqual(['ex-row'])
  expect(await exportBackup()).not.toContain('image/gif')
})

it('refuse un fichier invalide sans toucher aux animations en place', async () => {
  await importAnimations(file({ 'ex-squat': gif }))
  await expect(importAnimations(file({ 'ex-row': 'https://exemple.fr/a.gif' }))).rejects.toThrow()
  await expect(importAnimations('{"app":"meso"}')).rejects.toThrow()
  expect(await db.animations.count()).toBe(1)
})

it('n’associe des animations qu’à des exercices de la bibliothèque', () => {
  const ids = new Set(seedExercises.map((e) => e.id))
  expect(ids.size).toBe(seedExercises.length)
  expect(Object.keys(SOURCES as object).filter((id) => !ids.has(`ex-${id}`))).toEqual([])
})
