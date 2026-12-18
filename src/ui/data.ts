import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { db } from '../db/db'
import { alive } from '../db/repo'
import { defaultSettings, SETTINGS_ID } from '../db/seed'
import type { Category, Exercise, Settings } from '../domain/types'

export interface Library {
  /** Tous les exercices, supprimés compris : l'historique doit rester lisible. */
  byId: Map<string, Exercise>
  exercises: Exercise[]
  categories: Category[]
  categoryById: Map<string, Category>
  colorOf: (exercise: Exercise | undefined) => string
}

export function useLibrary(): Library | undefined {
  const raw = useLiveQuery(async () => ({ ex: await db.exercises.toArray(), cat: await db.categories.toArray() }), [])
  return useMemo(() => {
    if (!raw) return undefined
    const categoryById = new Map(raw.cat.map((c) => [c.id, c]))
    return {
      byId: new Map(raw.ex.map((e) => [e.id, e])),
      exercises: alive(raw.ex).sort((a, b) => a.name.localeCompare(b.name, 'fr')),
      categories: alive(raw.cat).sort((a, b) => a.order - b.order),
      categoryById,
      colorOf: (e) => (e && categoryById.get(e.categoryId)?.color) || 'gray',
    }
  }, [raw])
}

export function useSettings(): Settings {
  return useLiveQuery(() => db.settings.get(SETTINGS_ID), []) ?? defaultSettings
}