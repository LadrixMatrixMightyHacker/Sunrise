import { KINDS, type Kind, type SyncBase, type Tables, type WeightRange } from '../domain/types'
import { db } from './db'

/** Toutes les écritures passent par ce fichier : horodatage, drapeau `dirty` et réveil de la synchro. */

export const uid = (): string =>
  typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : // Contexte non sécurisé (test via http sur le réseau local).
      Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')

const listeners = new Set<() => void>()
export function onLocalChange(fn: () => void): () => void {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}
const changed = () => listeners.forEach((fn) => fn())

type Draft<K extends Kind> = Omit<Tables[K], keyof SyncBase> & { id?: string }

const stamp = <K extends Kind>(draft: Draft<K>) =>
  ({ ...draft, id: draft.id ?? uid(), updatedAt: Date.now(), deleted: 0, dirty: 1 }) as unknown as Tables[K]

export async function create<K extends Kind>(kind: K, draft: Draft<K>): Promise<Tables[K]> {
  const row = stamp(draft)
  await db.kind(kind).add(row)
  changed()
  return row
}

export async function createMany<K extends Kind>(kind: K, drafts: Draft<K>[]): Promise<void> {
  await db.kind(kind).bulkAdd(drafts.map((d) => stamp(d)))
  changed()
}

export async function patch<K extends Kind>(
  kind: K,
  id: string,
  changes: Partial<Draft<K>> | ((row: Tables[K]) => Partial<Draft<K>>),
): Promise<void> {
  const table = db.kind(kind)
  await db.transaction('rw', table, async () => {
    const row = await table.get(id)
    if (!row) return
    const next = typeof changes === 'function' ? changes(row) : changes
    await table.put({ ...row, ...next, updatedAt: Math.max(Date.now(), row.updatedAt + 1), dirty: 1 })
  })
  changed()
}

/** Suppression douce, pour qu'elle se propage aux autres appareils. */
export async function remove(kind: Kind, ids: string[]): Promise<void> {
  const table = db.table<SyncBase, string>(kind)
  await db.transaction('rw', table, async () => {
    for (const row of await table.bulkGet(ids)) {
      if (row) await table.put({ ...row, deleted: 1, dirty: 1, updatedAt: Math.max(Date.now(), row.updatedAt + 1) })
    }
  })
  changed()
}

/** Écrit une ligne dont l'identifiant vient de sa période : ressaisir la même période la remplace, même supprimée. */
async function put<K extends Kind>(kind: K, draft: Draft<K> & { id: string }): Promise<void> {
  const table = db.kind(kind)
  await db.transaction('rw', table, async () => {
    const before = await table.get(draft.id)
    const row = stamp<K>(draft)
    await table.put({ ...row, updatedAt: Math.max(row.updatedAt, (before?.updatedAt ?? 0) + 1) })
  })
  changed()
}

/** Une pesée par jour : peser deux fois le même jour, même sur deux appareils, remplace la valeur. */
export const saveWeighIn = (date: string, weight: number) => put('weighIns', { id: `poids-${date}`, date, weight })

/** Une fourchette par semaine et une par mois. */
export const saveWeightRange = (range: Pick<WeightRange, 'scope' | 'start' | 'min' | 'max'>) =>
  put('weightRanges', { ...range, id: `fourchette-${range.scope}-${range.start}` })

export const alive = <T extends SyncBase>(rows: T[]): T[] => rows.filter((r) => !r.deleted)

/* ---------- Sauvegarde fichier ---------- */

interface Backup {
  app: 'meso'
  version: 1
  exportedAt: string
  tables: Partial<Record<Kind, SyncBase[]>>
}

export async function exportBackup(): Promise<string> {
  const tables: Backup['tables'] = {}
  for (const k of KINDS) tables[k] = await db.table(k).toArray()
  const backup: Backup = { app: 'meso', version: 1, exportedAt: new Date().toISOString(), tables }
  return JSON.stringify(backup)
}

/** Fusionne une sauvegarde : pour chaque élément, la version la plus récente est gardée. */
export async function importBackup(text: string): Promise<number> {
  const data = JSON.parse(text) as Backup
  if (data.app !== 'meso' || data.version !== 1 || typeof data.tables !== 'object') throw new Error('Format inconnu')
  let count = 0
  await db.transaction('rw', KINDS, async () => {
    for (const k of KINDS) {
      const table = db.table<SyncBase, string>(k)
      for (const row of data.tables[k] ?? []) {
        if (typeof row?.id !== 'string' || typeof row.updatedAt !== 'number') throw new Error('Fichier abîmé')
        const local = await table.get(row.id)
        if (local && local.updatedAt >= row.updatedAt) continue
        await table.put({ ...row, dirty: 1 })
        count++
      }
    }
  })
  changed()
  return count
}