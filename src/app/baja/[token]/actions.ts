'use server'

import { redirect } from 'next/navigation'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'

/** Da de baja al lead (solo por POST: abrir el enlace del correo no hace nada por sí solo). */
export async function darseDeBaja(form: FormData) {
  const token = z.string().uuid().safeParse(form.get('token'))
  if (!token.success) redirect('/')
  await createAdminClient().from('leads').update({ baja: true }).eq('baja_token', token.data)
  redirect(`/baja/${token.data}?listo=1`)
}
