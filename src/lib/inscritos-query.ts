import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'

export interface FiltrosInscritos {
  masterclass?: string
  instituto?: string
  desde?: string
  hasta?: string
  perfil?: string
  estado?: string
  asistencia?: string // si | no | sin
  recordatorio?: string // si | no
  enlace?: string // si | no
  q?: string
  orden?: string
  pagina?: number
}

export const POR_PAGINA = 50

export interface FilaInscrito {
  id: string
  nombre: string
  email: string
  whatsapp: string | null
  profesion: string | null
  perfil: string | null
  masterclass_id: string | null
  masterclass_titulo: string | null
  instituto_nombre: string | null
  created_at: string
  estado: string
  asistio: boolean | null
  ultimo_envio: string | null
  recibio_recordatorio: boolean
  recibio_enlace: boolean
}

const ORDENES: Record<string, [string, boolean]> = {
  reciente: ['created_at', false],
  antiguo: ['created_at', true],
  nombre: ['nombre', true],
  email: ['email', true],
}

/** Aplica los filtros combinables de §9.3. Escapa el texto de búsqueda. */
export function consultaInscritos(supabase: SupabaseClient, f: FiltrosInscritos, paginar = true) {
  let q = supabase
    .from('inscripciones_admin')
    .select(
      'id, nombre, email, whatsapp, profesion, perfil, masterclass_id, masterclass_titulo, instituto_nombre, created_at, estado, asistio, ultimo_envio, recibio_recordatorio, recibio_enlace',
      { count: 'exact' },
    )
  if (f.masterclass) q = q.eq('masterclass_id', f.masterclass)
  if (f.instituto) q = q.eq('instituto_id', f.instituto)
  if (f.desde) q = q.gte('created_at', new Date(`${f.desde}T00:00:00-03:00`).toISOString())
  if (f.hasta) q = q.lte('created_at', new Date(`${f.hasta}T23:59:59-03:00`).toISOString())
  if (f.perfil) q = q.eq('perfil', f.perfil)
  if (f.estado) q = q.eq('estado', f.estado)
  if (f.asistencia === 'si') q = q.eq('asistio', true)
  if (f.asistencia === 'no') q = q.eq('asistio', false)
  if (f.asistencia === 'sin') q = q.is('asistio', null)
  if (f.recordatorio === 'si') q = q.eq('recibio_recordatorio', true)
  if (f.recordatorio === 'no') q = q.eq('recibio_recordatorio', false)
  if (f.enlace === 'si') q = q.eq('recibio_enlace', true)
  if (f.enlace === 'no') q = q.eq('recibio_enlace', false)
  if (f.q) {
    const t = f.q.replace(/[%,()*]/g, ' ').trim()
    if (t) q = q.or(`nombre.ilike.%${t}%,email.ilike.%${t}%`)
  }
  const [col, asc] = ORDENES[f.orden ?? 'reciente'] ?? ORDENES.reciente
  q = q.order(col, { ascending: asc })
  if (paginar) {
    const p = Math.max(f.pagina ?? 1, 1)
    q = q.range((p - 1) * POR_PAGINA, p * POR_PAGINA - 1)
  }
  return q
}

export function filtrosDesdeParams(sp: Record<string, string | undefined>): FiltrosInscritos {
  return {
    masterclass: sp.masterclass || undefined,
    instituto: sp.instituto || undefined,
    desde: sp.desde || undefined,
    hasta: sp.hasta || undefined,
    perfil: sp.perfil || undefined,
    estado: sp.estado || undefined,
    asistencia: sp.asistencia || undefined,
    recordatorio: sp.recordatorio || undefined,
    enlace: sp.enlace || undefined,
    q: sp.q || undefined,
    orden: sp.orden || undefined,
    pagina: sp.pagina ? Number(sp.pagina) || 1 : 1,
  }
}
