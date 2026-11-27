import 'server-only'
import { createPublicClient } from '@/lib/supabase/public'

export interface MasterclassPublica {
  id: string
  instituto_id: string
  instituto_nombre: string
  instituto_slug: string
  titulo: string
  slug: string
  descripcion: string | null
  temario: string | null
  docente: string | null
  imagen_path: string | null
  fecha_hora: string
  duracion_min: number
  cupos: number
  publico: string[]
  estado: 'publicada' | 'cerrada'
  cupos_ocupados: number
  cupos_disponibles: number
}

const COLUMNAS =
  'id, instituto_id, instituto_nombre, instituto_slug, titulo, slug, descripcion, temario, docente, imagen_path, fecha_hora, duracion_min, cupos, publico, estado, cupos_ocupados, cupos_disponibles'

/** Próximas masterclass publicadas (la vista pública nunca incluye el enlace de Zoom). */
export async function proximasMasterclass(institutoSlug?: string): Promise<MasterclassPublica[]> {
  const db = createPublicClient()
  let q = db
    .from('masterclasses_publicas')
    .select(COLUMNAS)
    .eq('estado', 'publicada')
    .gt('fecha_hora', new Date().toISOString())
    .order('fecha_hora', { ascending: true })
  if (institutoSlug) q = q.eq('instituto_slug', institutoSlug)
  const { data } = await q
  return (data ?? []) as MasterclassPublica[]
}

export async function masterclassPorSlug(slug: string): Promise<MasterclassPublica | null> {
  const db = createPublicClient()
  const { data } = await db.from('masterclasses_publicas').select(COLUMNAS).eq('slug', slug).maybeSingle()
  return (data as MasterclassPublica | null) ?? null
}

export async function institutosActivos(): Promise<{ id: string; nombre: string; slug: string }[]> {
  const db = createPublicClient()
  const { data } = await db.from('institutos').select('id, nombre, slug').eq('activo', true).order('orden')
  return data ?? []
}
