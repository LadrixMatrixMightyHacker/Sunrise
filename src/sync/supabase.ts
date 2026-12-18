import type { SupabaseClient } from '@supabase/supabase-js'
import type { Remote, RemoteRow } from './engine'
import { KEY_ID, KEY_KIND, type KeyInfo } from './crypto'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined
/** Version de démonstration : jamais de synchronisation, pour ne pas envoyer de fausses données sur le compte. */
export const demo = Boolean(import.meta.env.VITE_DEMO)
export const configured = Boolean(url && key) && !demo

let client: Promise<SupabaseClient> | null = null
/** Chargé seulement si la synchronisation est configurée. */
export const getClient = () =>
  (client ??= import('@supabase/supabase-js').then(({ createClient }) => createClient(url!, key!, { auth: { flowType: 'pkce' } })))

export class OfflineError extends Error {}

/** Serveur plus la ligne qui garde le sel et le vérificateur de la phrase secrète. */
export interface KeyedRemote extends Remote {
  getKeyInfo(): Promise<KeyInfo | null>
  putKeyInfo(info: KeyInfo): Promise<void>
}

export function supabaseRemote(supabase: SupabaseClient, userId: string): KeyedRemote {
  const check = (error: { message: string } | null) => {
    if (!error) return
    if (/fetch|network|load failed/i.test(error.message)) throw new OfflineError(error.message)
    throw new Error(error.message)
  }
  return {
    async push(rows) {
      const { error } = await supabase.from('records').upsert(rows.map((r) => ({ ...r, user_id: userId })), { onConflict: 'user_id,kind,id' })
      check(error)
    },
    async pull(rev, limit) {
      const { data, error } = await supabase
        .from('records')
        .select('kind,id,data,updated_at,deleted,rev')
        .gt('rev', rev)
        .order('rev')
        .limit(limit)
      check(error)
      return (data ?? []) as RemoteRow[]
    },
    async getKeyInfo() {
      const { data, error } = await supabase.from('records').select('data').eq('kind', KEY_KIND).eq('id', KEY_ID).maybeSingle()
      check(error)
      return (data?.data as KeyInfo | undefined) ?? null
    },
    async putKeyInfo(info) {
      const row = { user_id: userId, kind: KEY_KIND, id: KEY_ID, data: info, updated_at: info.updatedAt, deleted: false }
      const { error } = await supabase.from('records').upsert(row, { onConflict: 'user_id,kind,id' })
      check(error)
    },
  }
}