import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { syncListas } from '@/lib/jotform'
import { audit } from '@/lib/audit'

/**
 * Mantiene las listas del formulario de Jotform al día con el panel (PLAN.md §17).
 * Nunca lanza: si falla, deja registro y devuelve el error para mostrarlo en el panel.
 */
export async function sincronizarFormulario(userId?: string | null): Promise<{ ok: boolean; error?: string }> {
  if (!process.env.JOTFORM_API_KEY || !process.env.JOTFORM_FORM_ID) {
    return { ok: false, error: 'Jotform no está configurado (JOTFORM_API_KEY / JOTFORM_FORM_ID).' }
  }
  try {
    const db = createAdminClient()
    const { data, error } = await db
      .from('masterclasses_publicas')
      .select('id, titulo, fecha_hora, publico, cupos_disponibles, estado')
      .eq('estado', 'publicada')
      .gt('fecha_hora', new Date().toISOString())
      .gt('cupos_disponibles', 0)
    if (error) throw new Error(error.message)
    const resumen = await syncListas(data ?? [])
    await audit({ userId, accion: 'sincronizar_formulario', entidad: 'jotform', despues: resumen })
    return { ok: true }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    await audit({ userId, accion: 'sincronizar_formulario_error', entidad: 'jotform', despues: { error: msg } })
    return { ok: false, error: msg }
  }
}
