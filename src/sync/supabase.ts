import type { SupabaseClient } from '@supabase/supabase-js'
import type { Remote, RemoteRow } from './engine'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined
export const configured = Boolean(url && key)

let client: Promise<SupabaseClient> | null = null
/** Chargé seulement si la synchronisation est configurée. */
export const getClient = () =>
  (client ??= import('@supabase/supabase-js').then(({ createClient }) => createClient(url!, key!, { auth: { flowType: 'pkce' } })))

export class OfflineError extends Error {}

export function supabaseRemote(supabase: SupabaseClient, userId: string): Remote {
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
  }
}