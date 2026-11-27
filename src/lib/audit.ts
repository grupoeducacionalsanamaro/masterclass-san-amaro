import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'

export async function audit(p: {
  userId?: string | null
  accion: string
  entidad: string
  entidadId?: string | null
  antes?: unknown
  despues?: unknown
}) {
  try {
    const db = createAdminClient()
    await db.from('audit_log').insert({
      user_id: p.userId ?? null,
      accion: p.accion,
      entidad: p.entidad,
      entidad_id: p.entidadId ?? null,
      antes: p.antes ?? null,
      despues: p.despues ?? null,
    })
  } catch (e) {
    console.error('audit_log falló', e)
  }
}
