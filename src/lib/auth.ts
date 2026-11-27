import 'server-only'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export interface AdminSession {
  id: string
  email: string
  nombre: string
}

/** Devuelve el admin activo logueado, o null. */
export async function getAdmin(): Promise<AdminSession | null> {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  if (!data.user) return null
  const { data: admin } = await supabase
    .from('admin_users')
    .select('id, nombre, email, activo')
    .eq('id', data.user.id)
    .maybeSingle()
  if (!admin || !admin.activo) return null
  return { id: admin.id, email: admin.email, nombre: admin.nombre }
}

/** Para páginas del panel: redirige al login si no hay admin. */
export async function requireAdmin(): Promise<AdminSession> {
  const admin = await getAdmin()
  if (!admin) redirect('/admin/login')
  return admin
}

/** Para Server Actions: lanza error si no es admin (no basta con la interfaz, §11). */
export async function assertAdmin(): Promise<AdminSession> {
  const admin = await getAdmin()
  if (!admin) throw new Error('No autorizado')
  return admin
}
