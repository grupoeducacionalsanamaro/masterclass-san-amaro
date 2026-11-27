import 'server-only'
import { createClient as createSupabase } from '@supabase/supabase-js'

/** Cliente con service role: SOLO servidor (webhook, cron, acciones del panel ya autorizadas). */
export function createAdminClient() {
  return createSupabase(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
