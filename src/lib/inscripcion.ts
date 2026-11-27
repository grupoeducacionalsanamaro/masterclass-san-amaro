import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { resolverMasterclass, type EnvioParseado } from '@/lib/jotform'
import { cargarMasterclass, enviarConfirmacion, enviarUno } from '@/lib/email/envios'
import { sincronizarFormulario } from '@/lib/sync'
import { haIniciado } from '@/lib/time'
import { audit } from '@/lib/audit'

export interface ResultadoInscripcion {
  resultado: 'confirmada' | 'ya_inscrito' | 'sin_cupo' | 'interesado' | 'duplicada' | 'no_existe'
  inscripcionId: string
  /** Masterclass a la que quedó asociada (null = lista de interesados) */
  masterclassId: string | null
  motivo: string
}

/**
 * Registra una inscripción de forma atómica (cupos a prueba de carreras, ver función SQL `inscribir`).
 * La usan tanto el formulario propio como el webhook de Jotform.
 */
export async function registrarInscripcion(
  e: EnvioParseado,
  submissionId: string,
): Promise<{ ok: true; data: ResultadoInscripcion } | { ok: false; error: string }> {
  const db = createAdminClient()
  const { data: candidatas } = await db.from('masterclasses').select('id, titulo, slug, fecha_hora, publico, estado').in('estado', ['publicada', 'cerrada'])
  const lista = (candidatas ?? []) as { id: string; titulo: string; slug: string; fecha_hora: string; publico: string[]; estado: string }[]

  const res = resolverMasterclass(e, lista)
  let masterclassId = res.id
  const elegida = lista.find((m) => m.id === masterclassId)
  // Solo se inscribe a masterclass publicadas que no hayan empezado; si no, queda como interesado.
  if (elegida && (elegida.estado !== 'publicada' || haIniciado(elegida.fecha_hora))) masterclassId = null

  const { data: filas, error } = await db.rpc('inscribir', {
    p_masterclass: masterclassId,
    p_nombre: e.nombre,
    p_email: e.email,
    p_whatsapp: e.whatsapp || null,
    p_profesion: e.situacion || null,
    p_perfil: e.perfil,
    p_residencia: e.residencia || null,
    p_region: e.region || null,
    p_ciudad: e.ciudad || null,
    p_respuestas: { ...e.respuestas, _resolucion: res.motivo },
    p_submission: submissionId,
    p_utm: e.utm,
  })
  if (error || !filas?.[0]) {
    await audit({ accion: 'inscripcion_error', entidad: 'inscripcion', despues: { submissionId, error: error?.message } })
    return { ok: false, error: error?.message ?? 'Sin respuesta de la base de datos' }
  }
  const f = filas[0] as { resultado: ResultadoInscripcion['resultado']; inscripcion_id: string }
  return { ok: true, data: { resultado: f.resultado, inscripcionId: f.inscripcion_id, masterclassId, motivo: res.motivo } }
}

/** Correos y sincronización posteriores a una inscripción. Se ejecuta después de responder (no bloquea). */
export async function posInscripcion(r: ResultadoInscripcion, persona: { nombre: string; email: string }) {
  const db = createAdminClient()
  try {
    if (r.resultado === 'confirmada') {
      await enviarConfirmacion(r.inscripcionId)
    } else if (r.resultado === 'ya_inscrito') {
      await enviarConfirmacion(r.inscripcionId, true)
    } else if (r.resultado === 'sin_cupo' && r.masterclassId) {
      const ctx = await cargarMasterclass(r.masterclassId)
      if (ctx) await enviarUno('sin_cupo', ctx.m, { id: r.inscripcionId, nombre: persona.nombre, email: persona.email, cancel_token: '' }, null, { origen: 'sistema' })
    }
    // Solo se reescriben las listas de Jotform cuando el último cupo se acaba de ocupar
    // (evita gastar el límite diario de llamadas a su API).
    if (r.resultado === 'confirmada' && r.masterclassId) {
      const { data: vista } = await db.from('masterclasses_publicas').select('cupos_disponibles').eq('id', r.masterclassId).maybeSingle()
      if (vista && vista.cupos_disponibles === 0) await sincronizarFormulario()
    }
  } catch (err) {
    await audit({ accion: 'inscripcion_post_error', entidad: 'inscripcion', entidadId: r.inscripcionId, despues: { error: String(err) } })
  }
}
