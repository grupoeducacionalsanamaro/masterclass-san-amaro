import 'server-only'
import { cache } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export interface AdminSession {
  id: string
  email: string
  nombre: string
  rol: 'admin' | 'comercial'
}

/**
 * Devuelve el admin activo logueado, o null.
 * - `cache` evita repetir la verificación dentro de la misma petición (layout + página).
 * - `getClaims` valida la firma del JWT localmente (no viaja a Supabase Auth en cada clic).
 * - Se sigue consultando admin_users en cada petición: un admin desactivado pierde el acceso al instante.
 */
export const getAdmin = cache(async (): Promise<AdminSession | null> => {
  const supabase = await createClient()
  const { data: claims } = await supabase.auth.getClaims()
  const uid = claims?.claims?.sub
  if (!uid) return null
  const { data: admin } = await supabase.from('admin_users').select('id, nombre, email, activo, rol').eq('id', uid).maybeSingle()
  if (!admin || !admin.activo) return null
  return { id: admin.id, email: admin.email, nombre: admin.nombre, rol: admin.rol === 'comercial' ? 'comercial' : 'admin' }
})

/** Para páginas que modifican datos (crear, importar, invitar): los usuarios de solo lectura vuelven al inicio. */
export async function requireEditor(): Promise<AdminSession> {
  const admin = await requireAdmin()
  if (admin.rol !== 'admin') redirect('/admin')
  return admin
}

/** Para páginas del panel: redirige al login si no hay admin. */
export async function requireAdmin(): Promise<AdminSession> {
  const admin = await getAdmin()
  if (!admin) redirect('/admin/login')
  return admin
}

/** Para acciones que también puede hacer el usuario comercial (importar bases de leads). */
export async function assertStaff(): Promise<AdminSession> {
  const admin = await getAdmin()
  if (!admin) throw new Error('No autorizado')
  return admin
}

/** Para Server Actions: lanza error si no es admin (no basta con la interfaz, §11). */
export async function assertAdmin(): Promise<AdminSession> {
  const admin = await getAdmin()
  if (!admin) throw new Error('No autorizado')
  if (admin.rol !== 'admin') throw new Error('Tu usuario es de solo lectura: no puede hacer cambios.')
  return admin
}
