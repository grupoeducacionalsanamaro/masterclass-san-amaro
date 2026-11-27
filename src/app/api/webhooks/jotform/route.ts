import { timingSafeEqual } from 'node:crypto'
import { after } from 'next/server'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import { fetchSubmission, parseSubmission, resolverMasterclass } from '@/lib/jotform'
import { cargarMasterclass, enviarConfirmacion, enviarUno } from '@/lib/email/envios'
import { sincronizarFormulario } from '@/lib/sync'
import { haIniciado } from '@/lib/time'
import { audit } from '@/lib/audit'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

// Límite de tasa simple por IP (en memoria; protege de ráfagas dentro de una misma instancia).
const ventana = new Map<string, number[]>()
function limitado(ip: string, max = 30, ms = 60_000): boolean {
  const ahora = Date.now()
  const arr = (ventana.get(ip) ?? []).filter((t) => ahora - t < ms)
  arr.push(ahora)
  ventana.set(ip, arr)
  return arr.length > max
}

function tokenValido(recibido: string | null): boolean {
  const esperado = process.env.JOTFORM_WEBHOOK_TOKEN
  if (!esperado || !recibido) return false
  const a = Buffer.from(recibido)
  const b = Buffer.from(esperado)
  return a.length === b.length && timingSafeEqual(a, b)
}

const Datos = z.object({
  nombre: z.string().trim().min(2).max(200),
  email: z.string().trim().toLowerCase().email().max(254),
})

export async function POST(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'desconocida'
  if (limitado(ip)) return new Response('Demasiadas solicitudes', { status: 429 })

  const url = new URL(req.url)
  if (!tokenValido(url.searchParams.get('token'))) return new Response('No autorizado', { status: 401 })

  // Jotform envía application/x-www-form-urlencoded o multipart con submissionID y rawRequest.
  let submissionId = ''
  try {
    const form = await req.formData()
    submissionId = String(form.get('submissionID') ?? form.get('submission_id') ?? '').trim()
    if (!submissionId) {
      const raw = form.get('rawRequest')
      if (typeof raw === 'string') submissionId = String((JSON.parse(raw) as Record<string, unknown>).submission_id ?? '')
    }
  } catch {
    return new Response('Solicitud inválida', { status: 400 })
  }
  if (!/^\d{6,30}$/.test(submissionId)) return new Response('Solicitud inválida', { status: 400 })

  // Se confirma contra la API de Jotform: no se confía solo en el cuerpo recibido.
  const sub = await fetchSubmission(submissionId)
  if (!sub) {
    await audit({ accion: 'webhook_jotform_rechazado', entidad: 'inscripcion', despues: { submissionId, motivo: 'No se pudo confirmar en Jotform' } })
    return new Response('No se pudo confirmar el envío', { status: 502 }) // Jotform reintenta
  }
  if (process.env.JOTFORM_FORM_ID && sub.formId !== process.env.JOTFORM_FORM_ID) {
    return new Response('Formulario no esperado', { status: 400 })
  }

  const e = parseSubmission(sub.answers)
  const datos = Datos.safeParse({ nombre: e.nombre, email: e.email })
  if (!datos.success) {
    await audit({ accion: 'webhook_jotform_invalido', entidad: 'inscripcion', despues: { submissionId, errores: datos.error.flatten().fieldErrors } })
    return new Response('ok') // dato inválido: no tiene sentido que Jotform reintente
  }

  const db = createAdminClient()
  const { data: candidatas } = await db
    .from('masterclasses')
    .select('id, titulo, slug, fecha_hora, publico, estado')
    .in('estado', ['publicada', 'cerrada'])
  const lista = (candidatas ?? []) as { id: string; titulo: string; slug: string; fecha_hora: string; publico: string[]; estado: string }[]

  const res = resolverMasterclass(e, lista)
  let masterclassId = res.id
  const elegida = lista.find((m) => m.id === masterclassId)
  // Solo se inscribe a masterclass publicadas que no hayan empezado; si no, queda como interesado.
  if (elegida && (elegida.estado !== 'publicada' || haIniciado(elegida.fecha_hora))) masterclassId = null

  const { data: filas, error } = await db.rpc('inscribir', {
    p_masterclass: masterclassId,
    p_nombre: datos.data.nombre,
    p_email: datos.data.email,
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
    await audit({ accion: 'webhook_jotform_error', entidad: 'inscripcion', despues: { submissionId, error: error?.message } })
    return new Response('Error interno', { status: 500 }) // Jotform reintenta; la idempotencia evita duplicados
  }

  const { resultado, inscripcion_id } = filas[0] as { resultado: string; inscripcion_id: string }

  // Correo y sincronización de la lista se hacen después de responder (el correo no debe bloquear).
  after(async () => {
    try {
      if (resultado === 'confirmada') {
        await enviarConfirmacion(inscripcion_id)
      } else if (resultado === 'ya_inscrito') {
        await enviarConfirmacion(inscripcion_id, true)
      } else if (resultado === 'sin_cupo' && masterclassId) {
        const ctx = await cargarMasterclass(masterclassId)
        if (ctx) await enviarUno('sin_cupo', ctx.m, { id: inscripcion_id, nombre: datos.data.nombre, email: datos.data.email, cancel_token: '' }, null, { origen: 'sistema' })
      }
      // Solo se reescribe la lista del formulario cuando el último cupo se acaba de ocupar
      // (evita gastar el límite diario de llamadas a la API de Jotform).
      if (resultado === 'confirmada' && masterclassId) {
        const { data: vista } = await db.from('masterclasses_publicas').select('cupos_disponibles').eq('id', masterclassId).maybeSingle()
        if (vista && vista.cupos_disponibles === 0) await sincronizarFormulario()
      }
    } catch (err) {
      await audit({ accion: 'webhook_jotform_post_error', entidad: 'inscripcion', entidadId: inscripcion_id, despues: { error: String(err) } })
    }
  })

  return Response.json({ ok: true, resultado })
}
