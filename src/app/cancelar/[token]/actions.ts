'use server'

import { redirect } from 'next/navigation'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import { cargarMasterclass, enviarUno } from '@/lib/email/envios'
import { sincronizarFormulario } from '@/lib/sync'
import { audit } from '@/lib/audit'

const Token = z.string().uuid()

/** Cancela el cupo (solo por POST: abrir el enlace del correo no cancela nada). */
export async function cancelarCupo(form: FormData) {
  const token = Token.safeParse(form.get('token'))
  if (!token.success) redirect('/')
  const db = createAdminClient()

  const { data: i } = await db
    .from('inscripciones')
    .update({ estado: 'cancelada' })
    .eq('cancel_token', token.data)
    .eq('estado', 'confirmada')
    .select('id, nombre, email, cancel_token, masterclass_id')
    .maybeSingle()

  if (i?.masterclass_id) {
    await audit({ accion: 'cancelar_cupo', entidad: 'inscripcion', entidadId: i.id, despues: { origen: 'participante' } })
    const ctx = await cargarMasterclass(i.masterclass_id)
    if (ctx) await enviarUno('cancelacion', ctx.m, i, null, { origen: 'sistema', reenvio: true })
    await sincronizarFormulario() // el cupo liberado vuelve a aparecer en la lista del formulario
  }
  redirect(`/cancelar/${token.data}?listo=1`)
}
