import 'server-only'
import { createClient } from '@/lib/supabase/server'

/** Inscritos confirmados por masterclass (cupos ocupados). */
export async function ocupadosPorMasterclass(ids: string[]): Promise<Map<string, number>> {
  const mapa = new Map<string, number>()
  if (!ids.length) return mapa
  const supabase = await createClient()
  const { data } = await supabase.from('inscripciones').select('masterclass_id').in('masterclass_id', ids).eq('estado', 'confirmada').limit(50000)
  for (const r of data ?? []) mapa.set(r.masterclass_id as string, (mapa.get(r.masterclass_id as string) ?? 0) + 1)
  return mapa
}
