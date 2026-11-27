import 'server-only'
import { createClient as createSupabase } from '@supabase/supabase-js'

/** Cliente anónimo para la parte pública (solo vista masterclasses_publicas e institutos activos). */
export function createPublicClient() {
  return createSupabase(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
