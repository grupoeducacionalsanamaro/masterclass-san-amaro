import 'server-only'
import { Resend } from 'resend'
import { render } from '@react-email/render'
import { createAdminClient } from '@/lib/supabase/admin'
import { imagenUrl, siteUrl } from '@/lib/env'
import { fechaLarga, horaCL } from '@/lib/time'
import { renderAsunto, renderCuerpo, validarPlantilla, type Vars } from '@/lib/templates'
import { InvitacionCorreo, type TarjetaMasterclass } from './InvitacionCorreo'

export const ASUNTO_INVITACION = 'Te invitamos a las masterclass gratuitas de {instituto}'
export const INTRO_INVITACION = `Hola {nombre},

Gracias por tu interés en {instituto}. Queremos invitarte a participar, sin costo, en estas masterclass online y en vivo con docentes en ejercicio:`

export interface MasterclassDisponible {
  id: string
  instituto_id: string
  titulo: string
  slug: string
  instituto_nombre: string
  imagen_path: string | null
  docente: string | null
  fecha_hora: string
  cupos_disponibles: number
}

export interface LeadInvitable {
  id: string
  nombre: string | null
  email: string | null
  instituto_id: string | null
  baja_token: string
}

export interface FiltroInvitacion {
  instituto?: string
  importacion?: string
  fuente?: string
  /** Vuelve a invitar a quienes ya recibieron una invitación. */
  reinvitar?: boolean
  /** Masterclass elegidas para la invitación; si no se indica, entran todas las disponibles. */
  masterclasses?: string[]
}

const TAM_LOTE = 40

function resend() {
  const key = process.env.RESEND_API_KEY
  if (!key) throw new Error('Falta RESEND_API_KEY')
  return new Resend(key)
}
const remitente = () => process.env.EMAIL_FROM ?? 'Grupo Educacional San Amaro <onboarding@resend.dev>'
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Masterclass publicadas, futuras y con cupos, agrupadas por instituto. */
export async function masterclassDisponibles(solo?: string[]): Promise<Map<string, MasterclassDisponible[]>> {
  const db = createAdminClient()
  const { data } = await db
    .from('masterclasses_publicas')
    .select('id, instituto_id, instituto_nombre, titulo, slug, imagen_path, docente, fecha_hora, cupos_disponibles')
    .eq('estado', 'publicada')
    .gt('fecha_hora', new Date().toISOString())
    .gt('cupos_disponibles', 0)
    .order('fecha_hora', { ascending: true })
  const porInstituto = new Map<string, MasterclassDisponible[]>()
  for (const m of ((data ?? []) as MasterclassDisponible[]).filter((x) => !solo || solo.includes(x.id))) {
    porInstituto.set(m.instituto_id, [...(porInstituto.get(m.instituto_id) ?? []), m])
  }
  return porInstituto
}

export function validarInvitacion(asunto: string, intro: string): string[] {
  return validarPlantilla(asunto, intro)
}

async function armar(
  asunto: string,
  intro: string,
  lead: { nombre: string | null; baja_token: string },
  institutoNombre: string,
  mcs: MasterclassDisponible[],
  prueba = false,
) {
  const urlBaja = `${siteUrl()}/baja/${lead.baja_token}`
  const vars: Vars = { nombre: (lead.nombre ?? '').trim().split(/\s+/)[0] ?? '', instituto: institutoNombre }
  const subject = renderAsunto(asunto, vars)
  // Reservar cupo: enlace personal que inscribe con los datos ya cargados (en la prueba lleva a la página pública)
  const tarjetas: TarjetaMasterclass[] = mcs.map((m) => ({
    titulo: m.titulo,
    instituto: m.instituto_nombre,
    fecha: fechaLarga(m.fecha_hora),
    hora: horaCL(m.fecha_hora),
    docente: m.docente,
    imagen: imagenUrl(m.imagen_path),
    url: prueba ? `${siteUrl()}/m/${m.slug}` : `${siteUrl()}/reservar/${lead.baja_token}/${m.slug}`,
  }))
  const html = await render(
    InvitacionCorreo({ preview: subject, instituto: institutoNombre, intro: renderCuerpo(intro, vars), tarjetas, urlBaja, sitio: 'https://sanamaro.cl' }),
  )
  return { subject, html, urlBaja }
}

/** Leads que se pueden invitar ahora: con correo, sin baja, no invitados (salvo reinvitar) y con un instituto. */
export async function leadsInvitables(f: FiltroInvitacion, ids?: string[]) {
  const db = createAdminClient()
  const resumen = { total: 0, sinCorreo: 0, deBaja: 0, yaInvitados: 0, yaInscritos: 0, sinInstituto: 0, sinMasterclass: 0 }
  const elegibles: LeadInvitable[] = []

  // Quienes ya están inscritos no se invitan (mismo criterio que la importación)
  const insc: { email: string | null; whatsapp: string | null }[] = []
  for (let d = 0; ; d += 1000) {
    const { data } = await db.from('inscripciones').select('email, whatsapp').eq('estado', 'confirmada').range(d, d + 999)
    insc.push(...(data ?? []))
    if (!data || data.length < 1000) break
  }
  const tel = (s: string | null) => {
    const x = (s ?? '').replace(/\D/g, '')
    return x.length >= 8 ? x.slice(-9) : null
  }
  const emailsIns = new Set(insc.map((x) => (x.email ?? '').trim().toLowerCase()).filter(Boolean))
  const telsIns = new Set(insc.map((x) => tel(x.whatsapp)).filter((x): x is string => Boolean(x)))
  const disponibles = await masterclassDisponibles(f.masterclasses)

  for (let d = 0; ; d += 1000) {
    let q = db.from('leads').select('id, nombre, email, whatsapp, instituto_id, baja, baja_token, invitado_en')
    if (f.instituto) q = q.eq('instituto_id', f.instituto)
    if (f.importacion) q = q.eq('importacion_id', f.importacion)
    if (f.fuente) q = q.eq('fuente', f.fuente)
    if (ids) q = q.in('id', ids)
    const { data } = await q.order('created_at').range(d, d + 999)
    for (const l of data ?? []) {
      resumen.total++
      const email = (l.email as string | null)?.trim().toLowerCase() || null
      if (!email) resumen.sinCorreo++
      else if (l.baja) resumen.deBaja++
      else if (emailsIns.has(email) || (tel(l.whatsapp as string | null) && telsIns.has(tel(l.whatsapp as string | null)!))) resumen.yaInscritos++
      else if (l.invitado_en && !f.reinvitar) resumen.yaInvitados++
      else if (!l.instituto_id) resumen.sinInstituto++
      else if (!(disponibles.get(l.instituto_id as string)?.length)) resumen.sinMasterclass++
      else elegibles.push({ id: l.id as string, nombre: l.nombre as string | null, email, instituto_id: l.instituto_id as string, baja_token: l.baja_token as string })
    }
    if (!data || data.length < 1000) break
  }
  return { resumen, elegibles, disponibles }
}

async function nombresInstitutos(): Promise<Map<string, string>> {
  const { data } = await createAdminClient().from('institutos').select('id, nombre')
  return new Map((data ?? []).map((i) => [i.id as string, i.nombre as string]))
}

/** Envía las invitaciones a los leads indicados (máx. 40 por llamada). Cada lead recibe solo las masterclass de su instituto. */
export async function enviarInvitaciones(
  ids: string[],
  f: FiltroInvitacion,
  asunto: string,
  intro: string,
): Promise<{ enviados: number; errores: number; omitidos: number; detalle?: string }> {
  const errs = validarInvitacion(asunto, intro)
  if (errs.length) return { enviados: 0, errores: 0, omitidos: 0, detalle: errs.join(' ') }
  const db = createAdminClient()
  const { elegibles, disponibles } = await leadsInvitables(f, ids.slice(0, TAM_LOTE))
  const omitidos = Math.min(ids.length, TAM_LOTE) - elegibles.length
  const institutos = await nombresInstitutos()
  let enviados = 0
  let errores = 0

  // Se «reserva» cada lead antes de enviar: si alguien pulsa dos veces, nadie recibe dos correos
  const ahora = new Date().toISOString()
  const reservados: LeadInvitable[] = []
  for (const l of elegibles) {
    let r = db.from('leads').update({ invitado_en: ahora, invitacion_error: null }).eq('id', l.id).eq('baja', false)
    if (!f.reinvitar) r = r.is('invitado_en', null)
    const { data } = await r.select('id')
    if (data?.length) reservados.push(l)
  }

  try {
    const mensajes = await Promise.all(
      reservados.map(async (l) => {
        const { subject, html, urlBaja } = await armar(asunto, intro, l, institutos.get(l.instituto_id!) ?? '', disponibles.get(l.instituto_id!)!)
        return {
          from: remitente(),
          to: l.email!,
          replyTo: process.env.EMAIL_REPLY_TO || undefined,
          subject,
          html,
          headers: { 'List-Unsubscribe': `<${urlBaja}>` },
        }
      }),
    )
    if (mensajes.length) {
      const { error } = await resend().batch.send(mensajes)
      if (error) throw new Error(error.message)
      enviados = mensajes.length
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    // No quedaron enviados: se liberan para poder reintentar
    if (reservados.length) await db.from('leads').update({ invitado_en: null, invitacion_error: msg }).in('id', reservados.map((l) => l.id))
    errores = reservados.length
  }
  await esperar(500)
  return { enviados, errores, omitidos: omitidos + (elegibles.length - reservados.length) }
}

/** Correo de prueba: se manda a una dirección del equipo con las masterclass del instituto elegido. No marca a nadie como invitado. */
export async function enviarPrueba(destino: string, institutoId: string, asunto: string, intro: string, solo?: string[]): Promise<{ ok: boolean; error?: string }> {
  const errs = validarInvitacion(asunto, intro)
  if (errs.length) return { ok: false, error: errs.join(' ') }
  const disp = (await masterclassDisponibles(solo)).get(institutoId)
  if (!disp?.length) return { ok: false, error: 'Ese instituto no tiene masterclass seleccionadas para invitar.' }
  const nombre = (await nombresInstitutos()).get(institutoId) ?? ''
  const { subject, html } = await armar(asunto, intro, { nombre: 'Nombre', baja_token: '00000000-0000-0000-0000-000000000000' }, nombre, disp, true)
  const { error } = await resend().emails.send({ from: remitente(), to: destino, subject: `[PRUEBA] ${subject}`, html })
  return error ? { ok: false, error: error.message } : { ok: true }
}

export const TAMANO_LOTE_INVITACION = TAM_LOTE
