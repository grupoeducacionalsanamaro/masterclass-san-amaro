import { timingSafeEqual } from 'node:crypto'
import { after } from 'next/server'
import { z } from 'zod'
import { fetchSubmission, parseSubmission } from '@/lib/jotform'
import { posInscripcion, registrarInscripcion } from '@/lib/inscripcion'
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

/**
 * Webhook de Jotform (envíos hechos directamente en Jotform).
 * El formulario propio del sitio usa la misma lógica (lib/inscripcion) sin pasar por aquí.
 */
export async function POST(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'desconocida'
  if (limitado(ip)) return new Response('Demasiadas solicitudes', { status: 429 })

  const url = new URL(req.url)
  if (!tokenValido(url.searchParams.get('token'))) return new Response('No autorizado', { status: 401 })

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

  const r = await registrarInscripcion({ ...e, nombre: datos.data.nombre, email: datos.data.email }, submissionId)
  if (!r.ok) return new Response('Error interno', { status: 500 }) // Jotform reintenta; la idempotencia evita duplicados

  after(() => posInscripcion(r.data, datos.data))
  return Response.json({ ok: true, resultado: r.data.resultado })
}
