'use server'

import { redirect } from 'next/navigation'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { siteUrl } from '@/lib/env'

/**
 * Ingreso con correo y contraseña. Solo entra quien esté en admin_users y activo;
 * el mensaje de error es siempre el mismo para no revelar qué correos existen.
 */
export async function iniciarSesion(form: FormData) {
  const datos = z
    .object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(200) })
    .safeParse({ email: form.get('email'), password: form.get('password') })
  if (!datos.success) redirect('/admin/login?error=1')

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithPassword(datos.data)
  if (error || !data.user) redirect('/admin/login?error=1')

  const { data: admin } = await createAdminClient().from('admin_users').select('id').eq('id', data.user.id).eq('activo', true).maybeSingle()
  if (!admin) {
    await supabase.auth.signOut()
    redirect('/admin/login?error=1')
  }
  redirect('/admin')
}

/**
 * Envía el enlace mágico SOLO si el correo está en admin_users y activo.
 * La respuesta es siempre la misma para no revelar qué correos son administradores.
 */
export async function pedirEnlace(form: FormData) {
  const email = z.string().trim().toLowerCase().email().safeParse(form.get('email'))
  if (email.success) {
    const db = createAdminClient()
    const { data } = await db.from('admin_users').select('id').eq('email', email.data).eq('activo', true).maybeSingle()
    if (data) {
      const supabase = await createClient()
      await supabase.auth.signInWithOtp({
        email: email.data,
        options: { shouldCreateUser: false, emailRedirectTo: `${siteUrl()}/auth/callback` },
      })
    }
  }
  redirect('/admin/login?enviado=1')
}

export async function cerrarSesion() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/admin/login')
}
