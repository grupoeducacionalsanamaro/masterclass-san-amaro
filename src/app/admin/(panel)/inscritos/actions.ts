'use server'

import { z } from 'zod'
import { assertAdmin } from '@/lib/auth'
import { audit } from '@/lib/audit'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { consultaInscritos, type FiltrosInscritos } from '@/lib/inscritos-query'
import { cargarMasterclass, renderizar, type TipoCorreo } from '@/lib/email/envios'
import { validarPlantilla } from '@/lib/templates'
import { sincronizarFormulario } from '@/lib/sync'
import { enviarManual, type ResultadoManual } from '../masterclasses/actions'

const Ids = z.array(z.string().uuid()).min(1).max(5000)

export async function marcarAsistencia(ids: string[], valor: boolean | null): Promise<{ ok: boolean; n: number }> {
  const admin = await assertAdmin()
  const p = Ids.safeParse(ids)
  if (!p.success) return { ok: false, n: 0 }
  const { error } = await createAdminClient().from('inscripciones').update({ asistio: valor }).in('id', p.data)
  if (error) return { ok: false, n: 0 }
  await audit({ userId: admin.id, accion: 'marcar_asistencia', entidad: 'inscripcion', despues: { n: p.data.length, valor } })
  return { ok: true, n: p.data.length }
}

export async function cambiarEstadoInscripcion(id: string, accion: 'cancelar' | 'reactivar'): Promise<{ ok: boolean; mensaje: string }> {
  const admin = await assertAdmin()
  const i = z.string().uuid().parse(id)
  const db = createAdminClient()
  if (accion === 'cancelar') {
    await db.from('inscripciones').update({ estado: 'cancelada' }).eq('id', i)
    await audit({ userId: admin.id, accion: 'cancelar_cupo', entidad: 'inscripcion', entidadId: i, despues: { origen: 'admin' } })
    await sincronizarFormulario(admin.id)
    return { ok: true, mensaje: 'Inscripción cancelada' }
  }
  const { data } = await db.rpc('reactivar_inscripcion', { p_id: i })
  if (data === 'sin_cupo') return { ok: false, mensaje: 'No hay cupos disponibles para reactivarla.' }
  if (data !== 'ok') return { ok: false, mensaje: 'No se pudo reactivar.' }
  await audit({ userId: admin.id, accion: 'reactivar_inscripcion', entidad: 'inscripcion', entidadId: i })
  await sincronizarFormulario(admin.id)
  return { ok: true, mensaje: 'Inscripción reactivada' }
}

/** Envío manual usando como destinatarios el filtro activo (todas las páginas) */
export async function enviarManualFiltro(input: {
  id: string
  tipo: 'recordatorio' | 'enlace_acceso' | 'personalizado'
  filtros: FiltrosInscritos
  reenvio?: boolean
  asunto?: string
  cuerpo?: string
}): Promise<ResultadoManual> {
  await assertAdmin()
  const supabase = await createClient()
  const { data } = await consultaInscritos(supabase, { ...input.filtros, masterclass: input.id, estado: 'confirmada' }, false).limit(5000)
  const ids = (data ?? []).map((r) => (r as { id: string }).id)
  if (!ids.length) return { ok: false, mensaje: 'El filtro no incluye inscritos confirmados.' }
  return enviarManual({ id: input.id, tipo: input.tipo, ids, reenvio: input.reenvio, asunto: input.asunto, cuerpo: input.cuerpo })
}

/** Cuenta destinatarios del filtro (para el modal de confirmación) */
export async function contarFiltro(id: string, filtros: FiltrosInscritos): Promise<number> {
  await assertAdmin()
  const supabase = await createClient()
  const { count } = await consultaInscritos(supabase, { ...filtros, masterclass: id, estado: 'confirmada' }, false).limit(1)
  return count ?? 0
}

/** Vista previa del correo (con la plantilla guardada o con el texto que se está escribiendo) */
export async function vistaPreviaCorreo(
  id: string,
  tipo: TipoCorreo,
  texto?: { asunto: string; cuerpo: string },
): Promise<{ asunto: string; html: string; avisos: string[] } | null> {
  const admin = await assertAdmin()
  const ctx = await cargarMasterclass(id)
  if (!ctx) return null
  const plantilla = texto ? { asunto: texto.asunto.slice(0, 300), cuerpo: texto.cuerpo.slice(0, 20000) } : undefined
  const r = await renderizar(tipo, ctx.m, { id: 'previa', nombre: 'Persona de ejemplo', email: admin.email, cancel_token: '00000000-0000-0000-0000-000000000000' }, ctx.zoom, plantilla)
  const avisos = plantilla ? validarPlantilla(plantilla.asunto, plantilla.cuerpo) : []
  return { ...r, avisos }
}

/** Texto guardado de una plantilla (para precargarlo al escribir un mensaje personalizado) */
export async function plantillaGuardada(tipo: TipoCorreo): Promise<{ asunto: string; cuerpo: string } | null> {
  await assertAdmin()
  const { data } = await createAdminClient().from('plantillas_correo').select('asunto, cuerpo').eq('tipo', tipo).maybeSingle()
  return data ? { asunto: data.asunto as string, cuerpo: data.cuerpo as string } : null
}
