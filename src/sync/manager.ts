import { useSyncExternalStore } from 'react'
import { db } from '../db/db'
import { onLocalChange } from '../db/repo'
import { syncOnce } from './engine'
import { configured, getClient, OfflineError, supabaseRemote } from './supabase'

export type SyncState =
  | 'unconfigured' // pas de Supabase : application 100 % locale
  | 'signed-out'
  | 'other-account' // l'appareil contient les données d'un autre compte
  | 'offline'
  | 'syncing'
  | 'synced'
  | 'error'

export interface SyncStatus { state: SyncState; email: string | null; lastAt: number | null; error: string | null }

let status: SyncStatus = { state: configured ? 'offline' : 'unconfigured', email: null, lastAt: null, error: null }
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
    update({ state: 'syncing', email: user.email ?? null })
    await syncOnce(db, supabaseRemote(supabase, user.id))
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

/** Les données restent sur l'appareil ; seule la synchronisation s'arrête. */
export async function signOut(): Promise<void> {
  await (await getClient()).auth.signOut({ scope: 'local' })
  update({ state: 'signed-out', email: null })
}

export async function replaceLocalData(): Promise<void> {
  await db.reset()
  await syncNow()
}