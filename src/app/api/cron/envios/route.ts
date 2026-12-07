import { timingSafeEqual } from 'node:crypto'
import { createAdminClient } from '@/lib/supabase/admin'
import { enviarAlertaAdmin, enviarLote } from '@/lib/email/envios'
import { decidirAutomatizacion } from '@/lib/rules'
import { audit } from '@/lib/audit'
import { requiereZoom } from '@/lib/templates'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

function autorizado(req: Request): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const recibido = req.headers.get('authorization') ?? ''
  const esperado = `Bearer ${secret}`
  const a = Buffer.from(recibido)
  const b = Buffer.from(esperado)
  return a.length === b.length && timingSafeEqual(a, b)
}

interface Fila {
  id: string
  masterclass_id: string
  tipo: 'recordatorio' | 'enlace_acceso' | 'personalizado'
  minutos_antes: number
  requiere_enlace: boolean
  estado: string
  alerta_enviada: boolean
  masterclass: { fecha_hora: string; estado: string } | { fecha_hora: string; estado: string }[] | null
}

/**
 * Ejecuta las automatizaciones vencidas (PLAN.md §9.5). Se llama cada ~5 minutos.
 * - No envía si la masterclass ya inició.
 * - Si requiere enlace y no está cargado: marca "bloqueada_sin_enlace" y alerta a los admins (una vez).
 *   En la siguiente pasada, si el enlace ya está, la ejecuta.
 */
export async function GET(req: Request) {
  if (!autorizado(req)) return new Response('No autorizado', { status: 401 })
  const db = createAdminClient()
  const ahora = new Date()
  const resumen = { revisadas: 0, enviadas: 0, bloqueadas: 0, omitidas: 0 }

  const { data, error } = await db
    .from('automatizaciones')
    .select('id, masterclass_id, tipo, minutos_antes, requiere_enlace, estado, alerta_enviada, masterclass:masterclasses(fecha_hora, estado)')
    .eq('activa', true)
    .in('estado', ['pendiente', 'bloqueada_sin_enlace'])
  if (error) return Response.json({ error: error.message }, { status: 500 })

  for (const f of (data ?? []) as unknown as Fila[]) {
    const mc = Array.isArray(f.masterclass) ? f.masterclass[0] : f.masterclass
    if (!mc) continue
    resumen.revisadas++

    if (mc.estado === 'archivada') {
      await db.from('automatizaciones').update({ estado: 'cancelada' }).eq('id', f.id)
      resumen.omitidas++
      continue
    }
    // Borrador o cerrada: no se envía nada, pero la regla queda pendiente por si se vuelve a publicar
    if (mc.estado !== 'publicada') continue

    const { data: acceso } = await db.from('masterclass_acceso').select('zoom_url').eq('masterclass_id', f.masterclass_id).maybeSingle()
    // Un mensaje personalizado que usa {enlace_zoom} también espera a que el Zoom esté cargado
    let usaZoom = false
    if (f.tipo === 'personalizado') {
      const { data: pl } = await db.from('plantillas_correo').select('asunto, cuerpo').eq('tipo', 'personalizado').maybeSingle()
      usaZoom = pl ? requiereZoom(`${pl.asunto}\n${pl.cuerpo}`) : false
    }
    const decision = decidirAutomatizacion({
      ahora,
      fechaHora: new Date(mc.fecha_hora),
      minutosAntes: f.minutos_antes,
      requiereEnlace: f.tipo === 'enlace_acceso' || f.requiere_enlace || usaZoom,
      tieneEnlace: Boolean(acceso?.zoom_url?.trim()),
    })

    if (decision.accion === 'esperar') continue

    if (decision.accion === 'omitir') {
      await db.from('automatizaciones').update({ estado: 'cancelada' }).eq('id', f.id)
      resumen.omitidas++
      continue
    }

    if (decision.accion === 'bloquear') {
      await db.from('automatizaciones').update({ estado: 'bloqueada_sin_enlace' }).eq('id', f.id)
      if (!f.alerta_enviada) {
        const ok = await enviarAlertaAdmin(f.masterclass_id)
        if (ok) await db.from('automatizaciones').update({ alerta_enviada: true }).eq('id', f.id)
        await audit({ accion: 'automatizacion_bloqueada', entidad: 'automatizacion', entidadId: f.id, despues: { alerta_enviada: ok } })
      }
      resumen.bloqueadas++
      continue
    }

    // Reclama la automatización de forma atómica para que dos ejecuciones no envíen dos veces.
    const { data: reclamada } = await db
      .from('automatizaciones')
      .update({ estado: 'ejecutada', ejecutada_en: ahora.toISOString() })
      .eq('id', f.id)
      .in('estado', ['pendiente', 'bloqueada_sin_enlace'])
      .select('id')
    if (!reclamada?.length) continue

    const r = await enviarLote(f.masterclass_id, f.tipo, null, { origen: 'automatico', automatizacionId: f.id })
    await audit({ accion: 'enviar_correo_automatico', entidad: 'masterclass', entidadId: f.masterclass_id, despues: { tipo: f.tipo, ...r } })
    resumen.enviadas++
  }

  return Response.json({ ok: true, ...resumen })
}
