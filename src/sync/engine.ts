import type { MesoDB } from '../db/db'
import { KINDS, type Kind, type SyncBase } from '../domain/types'

/** Ligne telle qu'échangée avec le serveur. */
export interface RemoteRow {
  kind: string
  id: string
  data: Record<string, unknown>
  updated_at: number
  deleted: boolean
  rev?: number
}

/** Tout serveur capable de ces deux opérations convient : Supabase n'est qu'un adaptateur. */
export interface Remote {
  push(rows: RemoteRow[]): Promise<void>
  /** Lignes dont la version est > rev, par version croissante. */
  pull(rev: number, limit: number): Promise<RemoteRow[]>
}

const PUSH_SIZE = 100
const PULL_SIZE = 200
/** On relit un peu en arrière : une écriture concurrente peut être validée dans le désordre. */
const OVERLAP = 50

/**
 * Un aller-retour complet : envoi des modifications locales, puis réception.
 * En cas de conflit, la version modifiée en dernier gagne, élément par élément
 * (une série = un élément, donc deux appareils ne s'écrasent pas au milieu d'une séance).
 */
export async function syncOnce(db: MesoDB, remote: Remote): Promise<{ pushed: number; pulled: number }> {
  let pushed = 0
  for (const kind of KINDS) {
    const table = db.table<SyncBase, string>(kind)
    const dirty = await table.where('dirty').equals(1).toArray()
    for (let i = 0; i < dirty.length; i += PUSH_SIZE) {
      const batch = dirty.slice(i, i + PUSH_SIZE)
      await remote.push(batch.map((row) => toRemote(kind, row)))
      await db.transaction('rw', table, async () => {
        for (const sent of batch) {
          const now = await table.get(sent.id)
          // Modifiée pendant l'envoi : elle reste à envoyer.
          if (now && now.updatedAt === sent.updatedAt) await table.update(sent.id, { dirty: 0 })
        }
      })
      pushed += batch.length
    }
  }

  let pulled = 0
  let cursor = Number((await db.meta.get('cursor'))?.value ?? 0)
  let from = Math.max(0, cursor - OVERLAP)
  for (;;) {
    const rows = await remote.pull(from, PULL_SIZE)
    await db.transaction('rw', [...KINDS, 'meta'], async () => {
      for (const row of rows) {
        if (!KINDS.includes(row.kind as Kind)) continue
        const table = db.table<SyncBase, string>(row.kind)
        const local = await table.get(row.id)
        if (local && local.updatedAt >= row.updated_at) continue
        await table.put({ ...row.data, id: row.id, updatedAt: row.updated_at, deleted: row.deleted ? 1 : 0, dirty: 0 })
        pulled++
      }
      from = rows.at(-1)?.rev ?? from
      cursor = Math.max(cursor, from)
      await db.meta.put({ key: 'cursor', value: cursor })
    })
    if (rows.length < PULL_SIZE) break
  }
  return { pushed, pulled }
}

function toRemote(kind: Kind, row: SyncBase): RemoteRow {
  const { id, updatedAt, deleted, dirty: _dirty, ...data } = row
  return { kind, id, data, updated_at: updatedAt, deleted: deleted === 1 }
}