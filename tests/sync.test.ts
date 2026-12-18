import 'fake-indexeddb/auto'
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'
import { MesoDB } from '../src/db/db'
import { syncOnce, type Remote, type RemoteRow } from '../src/sync/engine'
import type { SetLog } from '../src/domain/types'
import { encryptedRemote, newKeyInfo, unlock } from '../src/sync/crypto'

/**
 * Deux « téléphones » (Dexie) face au vrai fichier schema.sql exécuté dans un vrai PostgreSQL.
 * Seuls auth.users et auth.uid(), fournis par Supabase, sont simulés.
 */
const ALICE = '00000000-0000-0000-0000-00000000000a'
const BOB = '00000000-0000-0000-0000-00000000000b'
let pg: PGlite

const as = <T>(user: string, fn: (tx: Parameters<Parameters<PGlite['transaction']>[0]>[0]) => Promise<T>) =>
  pg.transaction(async (tx) => {
    await tx.query(`select set_config('app.uid', $1, true)`, [user])
    await tx.exec('set local role authenticated')
    return fn(tx)
  })

const remote = (user: string): Remote => ({
  push: (rows) =>
    as(user, async (tx) => {
      for (const r of rows)
        await tx.query(
          `insert into public.records (user_id, kind, id, data, updated_at, deleted) values ($1,$2,$3,$4,$5,$6)
           on conflict (user_id, kind, id) do update set data = excluded.data, updated_at = excluded.updated_at, deleted = excluded.deleted`,
          [user, r.kind, r.id, JSON.stringify(r.data), r.updated_at, r.deleted],
        )
    }) as Promise<void>,
  pull: (rev, limit) =>
    as(user, async (tx) => (await tx.query<RemoteRow>('select kind, id, data, updated_at, deleted, rev from public.records where rev > $1 order by rev limit $2', [rev, limit])).rows),
})

let n = 0
const device = async () => {
  const db = new MesoDB(`appareil-${n++}`)
  await db.open()
  return db
}
const setLog = (id: string, reps: number, updatedAt: number): SetLog => ({
  id, updatedAt, deleted: 0, dirty: 1, sessionLogId: 's', itemId: 'i', exerciseId: 'ex-squat', index: 0, date: '2026-12-15', target: {}, actual: { reps }, done: true, doneAt: updatedAt, extra: false,
})

beforeAll(async () => {
  pg = new PGlite()
  await pg.exec(`
    create role anon; create role authenticated;
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
    grant usage on schema auth, public to authenticated, anon;
    insert into auth.users values ('${ALICE}'), ('${BOB}');`)
  const sql = readFileSync('supabase/schema.sql', 'utf8')
  await pg.exec(sql)
  await pg.exec(sql) // rejouable sans erreur
})
beforeEach(() => pg.exec('truncate public.records'))
afterAll(() => pg.close())

it('transmet une série saisie sur un appareil à l’autre, sans dupliquer la bibliothèque', async () => {
  const [a, b] = [await device(), await device()]
  await a.setLogs.put(setLog('x', 5, 1000))
  await syncOnce(a, remote(ALICE))
  await syncOnce(b, remote(ALICE))
  expect((await b.setLogs.get('x'))!.actual.reps).toBe(5)
  expect(await b.exercises.count()).toBe(await a.exercises.count())
  expect(await a.setLogs.where('dirty').equals(1).count()).toBe(0)
})

it('garde la version la plus récente, quel que soit l’ordre d’envoi', async () => {
  const [a, b] = [await device(), await device()]
  await a.setLogs.put(setLog('x', 8, 2000))
  await b.setLogs.put(setLog('x', 5, 1000))
  await syncOnce(a, remote(ALICE))
  await syncOnce(b, remote(ALICE)) // plus ancien, envoyé après
  await syncOnce(a, remote(ALICE))
  expect((await a.setLogs.get('x'))!.actual.reps).toBe(8)
  expect((await b.setLogs.get('x'))!.actual.reps).toBe(8)
})

it('fusionne deux séries différentes de la même séance', async () => {
  const [a, b] = [await device(), await device()]
  await a.setLogs.put(setLog('x', 5, 1000))
  await b.setLogs.put(setLog('y', 6, 1001))
  for (const d of [a, b, a]) await syncOnce(d, remote(ALICE))
  expect(await a.setLogs.count()).toBe(2)
  expect(await b.setLogs.count()).toBe(2)
})

it('propage une suppression', async () => {
  const [a, b] = [await device(), await device()]
  await a.setLogs.put(setLog('x', 5, 1000))
  for (const d of [a, b]) await syncOnce(d, remote(ALICE))
  await b.setLogs.update('x', { deleted: 1, dirty: 1, updatedAt: 3000 })
  for (const d of [b, a]) await syncOnce(d, remote(ALICE))
  expect((await a.setLogs.get('x'))!.deleted).toBe(1)
})

it('garde les saisies en attente après une coupure, puis les envoie', async () => {
  const [a, b] = [await device(), await device()]
  await a.setLogs.put(setLog('x', 5, 1000))
  const cut: Remote = { push: () => Promise.reject(new Error('réseau coupé')), pull: () => Promise.resolve([]) }
  await expect(syncOnce(a, cut)).rejects.toThrow()
  expect((await a.setLogs.get('x'))!.dirty).toBe(1)
  for (const d of [a, b]) await syncOnce(d, remote(ALICE))
  expect(await b.setLogs.get('x')).toBeDefined()
})

it('ne perd pas une correction faite pendant l’envoi', async () => {
  const a = await device()
  await a.setLogs.put(setLog('x', 5, 1000))
  const real = remote(ALICE)
  await syncOnce(a, { pull: real.pull, push: async (rows) => {
    await real.push(rows)
    if (rows[0]!.kind === 'setLogs') await a.setLogs.put(setLog('x', 9, 1500))
  } })
  expect((await a.setLogs.get('x'))!).toMatchObject({ dirty: 1, actual: { reps: 9 } })
})

it('reçoit plusieurs pages', async () => {
  const [a, b] = [await device(), await device()]
  await a.setLogs.bulkPut(Array.from({ length: 450 }, (_, i) => setLog(`s${i}`, i, 1000 + i)))
  for (const d of [a, b]) await syncOnce(d, remote(ALICE))
  expect(await b.setLogs.count()).toBe(450)
})

it('isole les utilisateurs', async () => {
  const a = await device()
  await a.setLogs.put(setLog('x', 5, 1000))
  await syncOnce(a, remote(ALICE))
  expect(await remote(BOB).pull(0, 100)).toHaveLength(0)
  await expect(as(BOB, (tx) => tx.query(`insert into public.records (user_id, kind, id, data, updated_at) values ('${ALICE}', 'setLogs', 'z', '{}', 1)`))).rejects.toThrow(/row-level security/)
  await expect(pg.transaction(async (tx) => { await tx.exec('set local role anon'); await tx.query('select * from public.records') })).rejects.toThrow(/permission denied/)
})

// Chiffrement de bout en bout : peu de tours PBKDF2 pour garder des tests rapides.
const FAST = 1000

it('chiffre tout avant l’envoi : le serveur ne voit jamais le contenu', async () => {
  const [a, b] = [await device(), await device()]
  const { key, info } = await newKeyInfo('ma phrase secrète', FAST)
  await a.setLogs.put(setLog('x', 7, 1000))
  await syncOnce(a, encryptedRemote(remote(ALICE), key))
  const raw = await remote(ALICE).pull(0, 1000)
  expect(raw.length).toBeGreaterThan(0)
  expect(JSON.stringify(raw.map((r) => r.data))).not.toMatch(/ex-squat|sessionLogId|reps|Squat/)
  for (const r of raw) expect(Object.keys(r.data).sort()).toEqual(['c', 'iv', 'v'])
  // Un autre appareil retrouve la clé avec la phrase, puis les données.
  const keyB = await unlock('ma phrase secrète', info, FAST)
  expect(keyB).not.toBeNull()
  await syncOnce(b, encryptedRemote(remote(ALICE), keyB!))
  expect((await b.setLogs.get('x'))!.actual.reps).toBe(7)
})

it('refuse une mauvaise phrase secrète', async () => {
  const { info } = await newKeyInfo('la bonne phrase', FAST)
  expect(await unlock('la mauvaise phrase', info, FAST)).toBeNull()
})

it('ignore les lignes illisibles ou en clair sans perdre la pagination', async () => {
  const [a, b] = [await device(), await device()]
  const old = await newKeyInfo('ancienne phrase', FAST)
  const fresh = await newKeyInfo('nouvelle phrase', FAST)
  await a.setLogs.bulkPut(Array.from({ length: 250 }, (_, i) => setLog(`o${i}`, i, 1000 + i)))
  await syncOnce(a, encryptedRemote(remote(ALICE), old.key)) // restes d'une ancienne phrase
  await remote(ALICE).push([{ kind: 'setLogs', id: 'clair', data: { actual: { reps: 1 } }, updated_at: 5000, deleted: false }])
  const c = await device()
  await c.setLogs.put(setLog('n', 3, 6000))
  await syncOnce(c, encryptedRemote(remote(ALICE), fresh.key))
  await syncOnce(b, encryptedRemote(remote(ALICE), fresh.key))
  expect(await b.setLogs.get('clair')).toBeUndefined()
  expect(await b.setLogs.get('o0')).toBeUndefined()
  expect((await b.setLogs.get('n'))!.actual.reps).toBe(3)
})
