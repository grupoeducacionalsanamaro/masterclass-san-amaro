'use server'

import { randomUUID } from 'node:crypto'
import { after } from 'next/server'
import { headers } from 'next/headers'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import { FUTURA, REGIONES, type RespuestaInscripcion } from '@/lib/formulario'
import { FUTURA_INSTANCIA, etiquetasMasterclass, type EnvioParseado } from '@/lib/jotform'
import { crearEnvioJotform } from '@/lib/jotform-envio'
import { posInscripcion, registrarInscripcion } from '@/lib/inscripcion'
import { PERFILES, perfilDesdeSituacion } from '@/lib/perfiles'
import { haIniciado } from '@/lib/time'
import { validarCorreo } from '@/lib/correo-servidor'

// Límite de tasa por IP (en memoria): frena ráfagas de un mismo origen.
const ventana = new Map<string, number[]>()
function limitado(ip: string, max = 6, ms = 10 * 60_000): boolean {
  const ahora = Date.now()
  const arr = (ventana.get(ip) ?? []).filter((t) => ahora - t < ms)
  arr.push(ahora)
  ventana.set(ip, arr)
  return arr.length > max
}

const situaciones = PERFILES.map((p) => p.situacion) as [string, ...string[]]

const Schema = z
  .object({
    nombre: z.string().trim().min(2, 'Escribe tu nombre').max(80),
    apellidos: z.string().trim().min(2, 'Escribe tus apellidos').max(80),
    email: z.string().trim().toLowerCase().email('Revisa tu correo electrónico').max(254),
    telefono: z
      .string()
      .trim()
      .regex(/^\+?[\d\s().-]{8,20}$/, 'Escribe un teléfono válido, por ejemplo +56 9 1234 5678'),
    residencia: z.enum(['Chile', 'Extranjero'], { message: 'Elige dónde resides' }),
    region: z.string().trim().max(100).optional(),
    ciudad: z.string().trim().min(2, 'Escribe tu ciudad').max(100),
    situacion: z.enum(situaciones, { message: 'Elige tu situación profesional' }),
    otro: z.string().trim().max(120).optional(),
    masterclass: z.string().min(1, 'Elige una masterclass'),
    consentimiento: z.literal('1', { message: 'Debes autorizar el uso de tus datos para inscribirte' }),
    utm_source: z.string().max(200).optional(),
    utm_medium: z.string().max(200).optional(),
    utm_campaign: z.string().max(200).optional(),
    utm_content: z.string().max(200).optional(),
  })
  .superRefine((d, ctx) => {
    if (d.residencia === 'Chile' && (!d.region || !(REGIONES as readonly string[]).includes(d.region))) {
      ctx.addIssue({ code: 'custom', path: ['region'], message: 'Elige tu región' })
    }
  })

/** Inscripción desde el formulario propio. Guarda en nuestra base, deja respaldo en Jotform y envía la confirmación. */
export async function inscribirse(form: FormData): Promise<RespuestaInscripcion> {
  // Anti-spam: campo trampa y tiempo mínimo de llenado. A un bot se le responde "ok" sin guardar nada.
  const trampa = String(form.get('sitio_web') ?? '')
  const t0 = Number(form.get('t0') ?? 0)
  const falsoExito: RespuestaInscripcion = { ok: true, destino: '/gracias' }
  if (trampa || !t0 || Date.now() - t0 < 2500) return falsoExito

  const h = await headers()
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'desconocida'
  if (limitado(ip)) return { ok: false, mensaje: 'Hiciste demasiados intentos seguidos. Espera unos minutos y vuelve a intentarlo.' }

  const raw = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === 'string'))
  const p = Schema.safeParse(raw)
  if (!p.success) {
    const errores: Record<string, string> = {}
    for (const i of p.error.issues) errores[String(i.path[0])] ??= i.message
    return { ok: false, errores }
  }
  const d = p.data
  // Correo mal escrito o inexistente: se avisa en el campo y no se inscribe
  const vc = await validarCorreo(d.email)
  if (!vc.ok) return { ok: false, errores: { email: vc.mensaje } }
  const perfil = perfilDesdeSituacion(d.situacion)
  const situacionTexto = d.situacion === 'Otro' && d.otro ? `Otro: ${d.otro}` : d.situacion

  // La masterclass se valida en el servidor (nunca se confía en lo que manda el navegador)
  const db = createAdminClient()
  let masterclassId = ''
  let slug = ''
  let tituloLista = FUTURA_INSTANCIA
  let institutoNombre = ''
  if (d.masterclass !== FUTURA) {
    if (!/^[0-9a-f-]{36}$/i.test(d.masterclass)) return { ok: false, errores: { masterclass: 'Elige una masterclass válida' } }
    const { data: m } = await db
      .from('masterclasses')
      .select('id, titulo, slug, fecha_hora, estado, instituto:institutos(nombre)')
      .eq('id', d.masterclass)
      .maybeSingle()
    if (!m || m.estado !== 'publicada') return { ok: false, mensaje: 'Esta masterclass ya no está disponible para inscripción.' }
    if (haIniciado(m.fecha_hora)) return { ok: false, mensaje: 'Esta masterclass ya comenzó. Mira las próximas fechas.' }
    masterclassId = m.id
    slug = m.slug
    tituloLista = etiquetasMasterclass([m]).get(m.id) ?? m.titulo
    const inst = m.instituto as unknown as { nombre: string } | { nombre: string }[] | null
    institutoNombre = (Array.isArray(inst) ? inst[0]?.nombre : inst?.nombre) ?? ''
  }

  const utm = {
    utm_source: d.utm_source ?? '',
    utm_medium: d.utm_medium ?? '',
    utm_campaign: d.utm_campaign ?? '',
    utm_content: d.utm_content ?? '',
  }
  const nombreCompleto = `${d.nombre} ${d.apellidos}`.replace(/\s+/g, ' ').trim()
  const telefono = d.telefono.replace(/\s+/g, ' ')

  // Respaldo en Jotform (si falla, seguimos con un identificador propio)
  const jotformId = await crearEnvioJotform({
    nombre: d.nombre,
    apellidos: d.apellidos,
    email: d.email,
    telefono,
    residencia: d.residencia,
    region: d.residencia === 'Chile' ? (d.region ?? '') : '',
    ciudad: d.ciudad,
    situacion: d.situacion,
    perfil,
    etiquetaMasterclass: tituloLista,
    masterclassId,
    masterclassSlug: slug,
    instituto: institutoNombre,
    utm,
  })
  const submissionId = jotformId ?? `web-${randomUUID()}`

  const envio: EnvioParseado = {
    nombre: nombreCompleto,
    email: d.email,
    whatsapp: telefono,
    situacion: situacionTexto,
    perfil,
    residencia: d.residencia,
    region: d.residencia === 'Chile' ? (d.region ?? '') : '',
    ciudad: d.ciudad,
    masterclassId,
    masterclassSlug: slug,
    masterclassEtiqueta: masterclassId ? '' : FUTURA_INSTANCIA,
    instituto: institutoNombre,
    utm,
    respuestas: {
      '¿Dónde resides?': d.residencia,
      ...(d.residencia === 'Chile' && d.region ? { '¿En qué región resides?': d.region } : {}),
      '¿En qué ciudad resides?': d.ciudad,
      '¿Cuál es tu situación profesional actual?': situacionTexto,
      'Autorización de uso de datos': 'Autorizó',
      Origen: jotformId ? 'Formulario del sitio (respaldado en Jotform)' : 'Formulario del sitio',
    },
  }

  const r = await registrarInscripcion(envio, submissionId)
  if (!r.ok) return { ok: false, mensaje: 'No pudimos registrar tu inscripción. Intenta nuevamente en unos minutos.' }

  after(() => posInscripcion(r.data, { nombre: nombreCompleto, email: d.email }))

  const q = new URLSearchParams({ r: r.data.resultado })
  if (slug) q.set('m', slug)
  return { ok: true, destino: `/gracias?${q.toString()}` }
}
