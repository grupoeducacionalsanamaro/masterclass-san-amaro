'use server'

import { revalidatePath } from 'next/cache'
import { assertAdmin } from '@/lib/auth'
import { audit } from '@/lib/audit'
import { createAdminClient } from '@/lib/supabase/admin'
import { sincronizarFormulario } from '@/lib/sync'
import { calcularSobrantes, type FilaDuplicada } from '@/lib/duplicados'

/** Cancela las inscripciones repetidas (misma persona en la misma masterclass), conservando la más antigua. */
export async function borrarDuplicadosInscritos(): Promise<{ ok: boolean; mensaje: string }> {
  const admin = await assertAdmin()
  const db = createAdminClient()
  const { data, error } = await db.from('inscritos_posibles_duplicados').select('id, masterclass_id, whatsapp, email, created_at')
  if (error) return { ok: false, mensaje: 'No se pudo revisar la lista.' }
  const ids = calcularSobrantes((data ?? []) as FilaDuplicada[])
  if (!ids.length) return { ok: true, mensaje: 'No había duplicados seguros de borrar.' }
  const { error: e2 } = await db.from('inscripciones').update({ estado: 'cancelada' }).in('id', ids).eq('estado', 'confirmada')
  if (e2) return { ok: false, mensaje: 'No se pudo completar el borrado.' }
  await audit({ userId: admin.id, accion: 'borrar_duplicados_inscritos', entidad: 'inscripcion', despues: { n: ids.length, ids } })
  await sincronizarFormulario(admin.id)
  revalidatePath('/admin/duplicados')
  return { ok: true, mensaje: `Listo: se borraron ${ids.length} inscripción${ids.length === 1 ? '' : 'es'} repetida${ids.length === 1 ? '' : 's'}.` }
}
