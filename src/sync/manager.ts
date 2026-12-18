import { useSyncExternalStore } from 'react'
import { db } from '../db/db'
import { onLocalChange } from '../db/repo'
import { KINDS, type SyncBase } from '../domain/types'
import { encryptedRemote, keyStamp, newKeyInfo, unlock } from './crypto'
import { syncOnce } from './engine'
import { configured, getClient, OfflineError, supabaseRemote, type KeyedRemote } from './supabase'

export type SyncState =
  | 'unconfigured' // pas de Supabase : application 100 % locale
  | 'signed-out'
  | 'other-account' // l'appareil contient les données d'un autre compte
  | 'needs-passphrase' // connecté, mais la phrase secrète n'est pas encore choisie ou saisie ici
  | 'offline'
  | 'syncing'
  | 'synced'
  | 'error'

/** create : aucune phrase n'existe encore pour ce compte ; changed : elle a été changée sur un autre appareil. */
export type PassphraseMode = 'create' | 'unlock' | 'changed'

export interface SyncStatus { state: SyncState; email: string | null; lastAt: number | null; error: string | null; passphrase: PassphraseMode | null }

let status: SyncStatus = { state: configured ? 'offline' : 'unconfigured', email: null, lastAt: null, error: null, passphrase: null }
const subs = new Set<() => void>()
const update = (next: Partial<SyncStatus>) => {
  status = { ...status, ...next }
  subs.forEach((fn) => fn())
}
export const useSyncStatus = () => useSyncExternalStore((fn) => { subs.add(fn); return () => void subs.delete(fn) }, () => status)

let running = false
let again = false
let timer: ReturnType<typeof setTimeout> | undefined

export async function syncNow(): Promise<void> {
  if (!configured) return
  if (!navigator.onLine) return update({ state: 'offline' })
  if (running) return void (again = true)
  running = true
  try {
    const supabase = await getClient()
    const { data, error } = await supabase.auth.getSession()
    if (error && /fetch|network/i.test(error.message)) throw new OfflineError(error.message)
    const user = data.session?.user
    if (!user) return update({ state: 'signed-out', email: null })
    const owner = (await db.meta.get('userId'))?.value
    // Ne jamais verser les données d'un compte dans un autre.
    if (owner && owner !== user.id) return update({ state: 'other-account', email: user.email ?? null })
    if (!owner) await db.meta.put({ key: 'userId', value: user.id })
    const remote = supabaseRemote(supabase, user.id)
    await finishPassphraseChange(remote)
    // Rien ne part sans chiffrement : sans clé valable sur cet appareil, la synchronisation attend.
    const info = await remote.getKeyInfo()
    const key = (await db.meta.get('cryptoKey'))?.value
    const stamp = (await db.meta.get('cryptoStamp'))?.value
    if (!info || !(key instanceof CryptoKey) || stamp !== keyStamp(info))
      return update({ state: 'needs-passphrase', email: user.email ?? null, passphrase: !info ? 'create' : key ? 'changed' : 'unlock' })
    update({ state: 'syncing', email: user.email ?? null, passphrase: null })
    await syncOnce(db, encryptedRemote(remote, key))
    update({ state: 'synced', lastAt: Date.now(), error: null })
  } catch (e) {
    if (e instanceof OfflineError || !navigator.onLine) update({ state: 'offline' })
    else update({ state: 'error', error: e instanceof Error ? e.message : String(e) })
  } finally {
    running = false
    if (again) {
      again = false
      schedule(500)
    }
  }
}

const schedule = (delay: number) => {
  clearTimeout(timer)
  timer = setTimeout(() => void syncNow(), delay)
}

/** Synchronise au démarrage, au retour du réseau, au retour au premier plan et après chaque saisie. */
export function startSync(): void {
  if (!configured) return
  onLocalChange(() => schedule(2000))
  window.addEventListener('online', () => schedule(0))
  window.addEventListener('offline', () => update({ state: 'offline' }))
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && schedule(0))
  setInterval(() => document.visibilityState === 'visible' && void syncNow(), 60000)
  schedule(0)
}

export async function signIn(email: string, password: string): Promise<void> {
  const { error } = await (await getClient()).auth.signInWithPassword({ email, password })
  if (error) throw new Error(/invalid/i.test(error.message) ? 'Adresse ou mot de passe incorrect.' : error.message)
  await syncNow()
}

/** Renvoie true s'il faut confirmer l'adresse par e-mail avant de se connecter. */
export async function signUp(email: string, password: string): Promise<boolean> {
  const redirect = location.origin + location.pathname
  const { data, error } = await (await getClient()).auth.signUp({ email, password, options: { emailRedirectTo: redirect } })
  if (error) throw new Error(error.message)
  if (data.session) await syncNow()
  return !data.session
}

async function currentRemote(): Promise<KeyedRemote> {
  const supabase = await getClient()
  const user = (await supabase.auth.getSession()).data.session?.user
  if (!user) throw new Error('Connecte-toi d’abord.')
  return supabaseRemote(supabase, user.id)
}

async function saveKey(key: CryptoKey, stamp: string) {
  await db.meta.bulkPut([{ key: 'cryptoKey', value: key }, { key: 'cryptoStamp', value: stamp }])
}

/** Choisir la phrase secrète (premier appareil) ou la saisir (appareils suivants). */
export async function enterPassphrase(passphrase: string): Promise<void> {
  const remote = await currentRemote()
  const info = await remote.getKeyInfo()
  if (!info) {
    const created = await newKeyInfo(passphrase)
    await remote.putKeyInfo(created.info)
    await saveKey(created.key, keyStamp(created.info))
  } else {
    const key = await unlock(passphrase, info)
    if (!key) throw new Error('Phrase secrète incorrecte.')
    await saveKey(key, keyStamp(info))
  }
  await syncNow()
}

/**
 * Nouvelle phrase secrète, à partir des données de cet appareil : tout est renvoyé chiffré avec
 * la nouvelle clé, et les autres appareils redemandent la phrase. Sert aussi en cas d'oubli.
 */
export async function changePassphrase(passphrase: string): Promise<void> {
  const remote = await currentRemote()
  if (status.state === 'synced') await syncNow() // récupérer d'abord ce qui manque, tant que l'ancienne clé marche
  const { key, info } = await newKeyInfo(passphrase)
  const now = Date.now()
  // Tout est marqué à renvoyer, avec une date plus récente que la copie du serveur.
  await db.transaction('rw', [...KINDS, 'meta'], async () => {
    for (const kind of KINDS) {
      const table = db.table<SyncBase, string>(kind)
      await table.toCollection().modify((row) => {
        row.dirty = 1
        row.updatedAt = Math.max(row.updatedAt + 1, now)
      })
    }
    await saveKey(key, keyStamp(info))
    await db.meta.put({ key: 'pendingKeyInfo', value: JSON.stringify(info) })
  })
  await finishPassphraseChange(remote)
  await syncNow()
}

/** Publie la nouvelle phrase si un changement a été interrompu (réseau coupé, appli fermée). */
async function finishPassphraseChange(remote: KeyedRemote) {
  const pending = (await db.meta.get('pendingKeyInfo'))?.value
  if (typeof pending !== 'string') return
  await remote.putKeyInfo(JSON.parse(pending))
  await db.meta.delete('pendingKeyInfo')
}

/** Les données restent sur l'appareil ; seule la synchronisation s'arrête. La clé est oubliée. */
export async function signOut(): Promise<void> {
  await (await getClient()).auth.signOut({ scope: 'local' })
  await db.meta.bulkDelete(['cryptoKey', 'cryptoStamp'])
  update({ state: 'signed-out', email: null, passphrase: null })
}

export async function replaceLocalData(): Promise<void> {
  await db.reset()
  await syncNow()
}