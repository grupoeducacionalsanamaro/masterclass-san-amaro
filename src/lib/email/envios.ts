import 'server-only'
import { Resend } from 'resend'
import { render } from '@react-email/render'
import { createEvent } from 'ics'
import { createAdminClient } from '@/lib/supabase/admin'
import { adminAlertEmails, imagenUrl, siteUrl } from '@/lib/env'
import { fechaCL, horaCL } from '@/lib/time'
import { renderAsunto, renderCuerpo, requiereZoom, validarPlantilla, type Vars } from '@/lib/templates'
import { CorreoLayout } from './Layout'

export type TipoCorreo =
  | 'confirmacion'
  | 'recordatorio'
  | 'enlace_acceso'
  | 'sin_cupo'
  | 'cancelacion'
  | 'alerta_admin'
  | 'cambio_fecha'
  | 'personalizado'

/** Solo estos tipos pueden llevar el enlace de Zoom (PLAN.md §10). */
const TIPOS_CON_ZOOM: TipoCorreo[] = ['recordatorio', 'enlace_acceso', 'personalizado']

export interface MasterclassCtx {
  id: string
  titulo: string
  slug: string
  docente: string | null
  imagen_path: string | null
  fecha_hora: string
  duracion_min: number
  instituto: { nombre: string } | null
}

export interface InscripcionCtx {
  id: string
  nombre: string
  email: string
  cancel_token: string
}

interface Opts {
  origen: 'automatico' | 'manual' | 'sistema'
  userId?: string | null
  reenvio?: boolean
  automatizacionId?: string | null
  /** Texto propio para este envío (mensaje personalizado); si no, se usa la plantilla guardada. */
  plantilla?: { asunto: string; cuerpo: string }
}

export interface ResultadoEnvio {
  enviados: number
  errores: number
  omitidos: number
  detalle?: string
  /** Resend dijo que se agotó el cupo diario de envíos: lo que falta se reintenta más tarde. */
  cuota?: boolean
}

export const MSG_CUOTA = 'Se agotó el cupo diario de envíos de correo (Resend). Se reintenta solo cuando se renueve.'
/** Resend responde «You have reached your daily email sending quota» cuando se acaba el cupo del día. */
export function esErrorCuota(msg: string | null | undefined): boolean {
  return /daily email sending quota|daily.*quota|cupo diario de env/i.test(msg ?? '')
}

const TAM_LOTE = 50

function resend() {
  const key = process.env.RESEND_API_KEY
  if (!key) throw new Error('Falta RESEND_API_KEY')
  return new Resend(key)
}

function remitente() {
  return process.env.EMAIL_FROM ?? 'Grupo Educacional San Amaro <onboarding@resend.dev>'
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))

export async function cargarMasterclass(id: string): Promise<{ m: MasterclassCtx; zoom: string | null } | null> {
  const db = createAdminClient()
  const { data } = await db
    .from('masterclasses')
    .select('id, titulo, slug, docente, imagen_path, fecha_hora, duracion_min, instituto:institutos(nombre)')
    .eq('id', id)
    .maybeSingle()
  if (!data) return null
  const { data: acceso } = await db.from('masterclass_acceso').select('zoom_url').eq('masterclass_id', id).maybeSingle()
  const inst = data.instituto as unknown as { nombre: string } | { nombre: string }[] | null
  const m = { ...data, instituto: Array.isArray(inst) ? inst[0] ?? null : inst } as MasterclassCtx
  return { m, zoom: acceso?.zoom_url?.trim() || null }
}

export function construirVars(tipo: TipoCorreo, m: MasterclassCtx, i: InscripcionCtx | null, zoom: string | null): Vars {
  return {
    nombre: i?.nombre ?? '',
    masterclass: m.titulo,
    instituto: m.instituto?.nombre ?? '',
    docente: m.docente ?? '',
    fecha: fechaCL(m.fecha_hora),
    hora: horaCL(m.fecha_hora),
    enlace_zoom: TIPOS_CON_ZOOM.includes(tipo) && zoom ? zoom : undefined,
    enlace_cancelar: i ? `${siteUrl()}/cancelar/${i.cancel_token}` : '',
    enlace_masterclass: `${siteUrl()}/m/${m.slug}`,
  }
}

async function cargarPlantilla(tipo: TipoCorreo) {
  const db = createAdminClient()
  const { data, error } = await db.from('plantillas_correo').select('asunto, cuerpo').eq('tipo', tipo).single()
  if (error || !data) throw new Error(`No existe la plantilla "${tipo}"`)
  return data as { asunto: string; cuerpo: string }
}

export async function renderizar(
  tipo: TipoCorreo,
  m: MasterclassCtx,
  i: InscripcionCtx | null,
  zoom: string | null,
  plantilla?: { asunto: string; cuerpo: string },
) {
  const p = plantilla ?? (await cargarPlantilla(tipo))
  const vars = construirVars(tipo, m, i, zoom)
  const asunto = renderAsunto(p.asunto, vars)
  const bloques = renderCuerpo(p.cuerpo, vars)
  const html = await render(
    CorreoLayout({ preview: asunto, bloques, imagen: tipo === 'alerta_admin' ? null : imagenUrl(m.imagen_path), alerta: tipo === 'alerta_admin' }),
  )
  return { asunto, html }
}

function archivoIcs(m: MasterclassCtx): string | null {
  const d = new Date(m.fecha_hora)
  const { error, value } = createEvent({
    title: m.titulo,
    description: `${m.instituto?.nombre ?? ''}${m.docente ? ` · ${m.docente}` : ''}. El enlace de acceso llegará por correo antes del inicio.`,
    start: [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes()],
    startInputType: 'utc',
    startOutputType: 'utc',
    duration: { minutes: m.duracion_min },
    url: `${siteUrl()}/m/${m.slug}`,
  })
  return error ? null : (value ?? null)
}

/** Envía un correo suelto (confirmación, cancelación, sin cupo, cambio de fecha, prueba) y lo registra. */
export async function enviarUno(
  tipo: TipoCorreo,
  m: MasterclassCtx,
  i: InscripcionCtx,
  zoom: string | null,
  opts: Opts,
): Promise<{ ok: boolean; error?: string }> {
  const db = createAdminClient()
  const reenvio = opts.reenvio ?? false
  const { data: fila, error: eIns } = await db
    .from('envios_correo')
    .insert({
      inscripcion_id: i.id,
      masterclass_id: m.id,
      tipo,
      origen: opts.origen,
      automatizacion_id: opts.automatizacionId ?? null,
      enviado_por: opts.userId ?? null,
      reenvio,
      estado: 'pendiente',
    })
    .select('id')
    .single()
  if (eIns) {
    if (eIns.code === '23505') return { ok: true } // ya enviado: no se repite
    return { ok: false, error: eIns.message }
  }
  try {
    const { asunto, html } = await renderizar(tipo, m, i, zoom)
    const ics = tipo === 'confirmacion' ? archivoIcs(m) : null
    const { data, error } = await resend().emails.send({
      from: remitente(),
      to: i.email,
      replyTo: process.env.EMAIL_REPLY_TO || undefined,
      subject: asunto,
      html,
      attachments: ics ? [{ filename: 'masterclass.ics', content: Buffer.from(ics).toString('base64') }] : undefined,
    })
    if (error) throw new Error(error.message)
    await db.from('envios_correo').update({ estado: 'enviado', resend_id: data?.id ?? null, enviado_en: new Date().toISOString() }).eq('id', fila.id)
    return { ok: true }
  } catch (e) {
    const crudo = e instanceof Error ? e.message : String(e)
    const msg = esErrorCuota(crudo) ? MSG_CUOTA : crudo
    await db.from('envios_correo').update({ estado: 'error', error: msg }).eq('id', fila.id)
    return { ok: false, error: msg }
  }
}

/** Confirmación de inscripción (siempre SIN enlace de Zoom). */
export async function enviarConfirmacion(inscripcionId: string, reenvio = false) {
  const db = createAdminClient()
  const { data: i } = await db.from('inscripciones').select('id, nombre, email, cancel_token, masterclass_id').eq('id', inscripcionId).single()
  if (!i?.masterclass_id) return
  const ctx = await cargarMasterclass(i.masterclass_id)
  if (!ctx) return
  await enviarUno('confirmacion', ctx.m, i, null, { origen: 'sistema', reenvio })
}

/** Envío en lote a los inscritos confirmados de una masterclass (manual o automático). */
export async function enviarLote(
  masterclassId: string,
  tipo: 'recordatorio' | 'enlace_acceso' | 'personalizado',
  inscripcionIds: string[] | null,
  opts: Opts,
): Promise<ResultadoEnvio> {
  const db = createAdminClient()
  const ctx = await cargarMasterclass(masterclassId)
  if (!ctx) return { enviados: 0, errores: 0, omitidos: 0, detalle: 'La masterclass no existe' }
  if (tipo === 'enlace_acceso' && !ctx.zoom) {
    return { enviados: 0, errores: 0, omitidos: 0, detalle: 'No se puede enviar el enlace de acceso: falta cargar el enlace de Zoom.' }
  }
  // Mensaje personalizado: se valida el texto y se exige el Zoom solo si el mensaje lo usa
  const plantillaPropia = opts.plantilla
  if (tipo === 'personalizado') {
    const base = plantillaPropia ?? (await cargarPlantilla(tipo))
    const errores = validarPlantilla(base.asunto, base.cuerpo)
    if (errores.length) return { enviados: 0, errores: 0, omitidos: 0, detalle: errores.join(' ') }
    if (!ctx.zoom && requiereZoom(`${base.asunto}
${base.cuerpo}`)) {
      return { enviados: 0, errores: 0, omitidos: 0, detalle: 'Tu mensaje usa el enlace de Zoom, pero aún no lo cargaste (pestaña «Acceso Zoom»). Cárgalo, o envuelve esa parte con «Solo si el Zoom ya está cargado».' }
    }
  }
  let q = db.from('inscripciones').select('id, nombre, email, cancel_token').eq('masterclass_id', masterclassId).eq('estado', 'confirmada')
  if (inscripcionIds) q = q.in('id', inscripcionIds)
  const { data: inscritos, error } = await q
  if (error) return { enviados: 0, errores: 0, omitidos: 0, detalle: error.message }
  let lista = (inscritos ?? []) as InscripcionCtx[]
  // Los mensajes personalizados son distintos cada vez: no se bloquean por «ya recibió uno»
  const reenvio = tipo === 'personalizado' ? true : (opts.reenvio ?? false)
  let omitidos = 0

  if (!reenvio && lista.length) {
    const { data: previos } = await db
      .from('envios_correo')
      .select('inscripcion_id')
      .eq('masterclass_id', masterclassId)
      .eq('tipo', tipo)
      .eq('reenvio', false)
      .in('estado', ['pendiente', 'enviado'])
    const ya = new Set((previos ?? []).map((p) => p.inscripcion_id as string))
    const antes = lista.length
    lista = lista.filter((x) => !ya.has(x.id))
    omitidos = antes - lista.length
  }
  if (!lista.length) return { enviados: 0, errores: 0, omitidos }

  const plantilla = plantillaPropia ?? (await cargarPlantilla(tipo))
  let enviados = 0
  let errores = 0
  let cuota = false

  for (let n = 0; n < lista.length; n += TAM_LOTE) {
    const lote = lista.slice(n, n + TAM_LOTE)
    const filas = lote.map((i) => ({
      inscripcion_id: i.id,
      masterclass_id: masterclassId,
      tipo,
      origen: opts.origen,
      automatizacion_id: opts.automatizacionId ?? null,
      enviado_por: opts.userId ?? null,
      reenvio,
      estado: 'pendiente' as const,
    }))
    const { data: insertadas, error: eIns } = await db.from('envios_correo').insert(filas).select('id, inscripcion_id')
    if (eIns || !insertadas) {
      errores += lote.length
      continue
    }
    const idPorInsc = new Map(insertadas.map((f) => [f.inscripcion_id as string, f.id as string]))
    try {
      const mensajes = await Promise.all(
        lote.map(async (i) => {
          const { asunto, html } = await renderizar(tipo, ctx.m, i, ctx.zoom, plantilla)
          return { from: remitente(), to: i.email, replyTo: process.env.EMAIL_REPLY_TO || undefined, subject: asunto, html }
        }),
      )
      const { data, error: eSend } = await resend().batch.send(mensajes)
      if (eSend || !data) throw new Error(eSend?.message ?? 'Resend no devolvió datos')
      const ids = (data as unknown as { data?: { id: string }[] }).data ?? (data as unknown as { id: string }[])
      for (let k = 0; k < lote.length; k++) {
        await db
          .from('envios_correo')
          .update({ estado: 'enviado', resend_id: ids[k]?.id ?? null, enviado_en: new Date().toISOString() })
          .eq('id', idPorInsc.get(lote[k].id)!)
        enviados++
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (esErrorCuota(msg)) {
        // Sin cupo no tiene sentido seguir: se descartan estos intentos (no quedan como «error») y lo que falta se reintenta después
        await db.from('envios_correo').delete().in('id', [...idPorInsc.values()])
        cuota = true
        break
      }
      await db.from('envios_correo').update({ estado: 'error', error: msg }).in('id', [...idPorInsc.values()])
      errores += lote.length
    }
    if (n + TAM_LOTE < lista.length) await esperar(600) // respeta el límite de tasa de Resend
  }
  if (cuota) {
    const faltan = lista.length - enviados - errores
    return {
      enviados,
      errores,
      omitidos,
      cuota: true,
      detalle: `Se agotó el cupo diario de envíos de correo. Se enviaron ${enviados} y faltan ${faltan}. Cuando se renueve el cupo (o si cambias de plan en Resend), vuelve a presionar el mismo botón: solo se envía a quienes aún no lo recibieron.`,
    }
  }
  return { enviados, errores, omitidos }
}

/** Reintenta los envíos fallidos de una masterclass. */
export async function reintentarErrores(masterclassId: string, userId: string | null): Promise<ResultadoEnvio> {
  const db = createAdminClient()
  const ctx = await cargarMasterclass(masterclassId)
  if (!ctx) return { enviados: 0, errores: 0, omitidos: 0 }
  const { data: fallidos } = await db
    .from('envios_correo')
    .select('id, tipo, inscripcion:inscripciones(id, nombre, email, cancel_token)')
    .eq('masterclass_id', masterclassId)
    .eq('estado', 'error')
  let enviados = 0
  let errores = 0
  for (const f of fallidos ?? []) {
    const tipo = f.tipo as TipoCorreo
    if (tipo === 'personalizado') {
      errores++ // el texto propio de cada envío no se guarda: hay que volver a enviarlo desde el panel
      continue
    }
    const insc = (Array.isArray(f.inscripcion) ? f.inscripcion[0] : f.inscripcion) as InscripcionCtx | null
    if (!insc) continue
    if (tipo === 'enlace_acceso' && !ctx.zoom) {
      errores++
      continue
    }
    try {
      const { asunto, html } = await renderizar(tipo, ctx.m, insc, ctx.zoom)
      const { data, error } = await resend().emails.send({ from: remitente(), to: insc.email, replyTo: process.env.EMAIL_REPLY_TO || undefined, subject: asunto, html })
      if (error) throw new Error(error.message)
      await db.from('envios_correo').update({ estado: 'enviado', error: null, resend_id: data?.id ?? null, enviado_en: new Date().toISOString(), enviado_por: userId }).eq('id', f.id)
      enviados++
    } catch (e) {
      const crudo = e instanceof Error ? e.message : String(e)
      await db.from('envios_correo').update({ error: esErrorCuota(crudo) ? MSG_CUOTA : crudo }).eq('id', f.id)
      errores++
      if (esErrorCuota(crudo)) return { enviados, errores, omitidos: 0, cuota: true, detalle: 'Se agotó el cupo diario de envíos de correo. Reintenta cuando se renueve.' }
    }
    await esperar(550)
  }
  return { enviados, errores, omitidos: 0 }
}

/** Envío de prueba al correo del administrador (no se registra en envios_correo). */
export async function enviarPrueba(
  tipo: TipoCorreo,
  masterclassId: string | null,
  destino: string,
  plantilla?: { asunto: string; cuerpo: string },
): Promise<{ ok: boolean; error?: string }> {
  if (plantilla) {
    const errores = validarPlantilla(plantilla.asunto, plantilla.cuerpo)
    if (errores.length) return { ok: false, error: errores.join(' ') }
  }
  try {
    const ctx = masterclassId ? await cargarMasterclass(masterclassId) : null
    const m: MasterclassCtx =
      ctx?.m ?? {
        id: 'ejemplo',
        titulo: 'Masterclass de ejemplo',
        slug: 'ejemplo',
        docente: 'Docente de ejemplo',
        imagen_path: null,
        fecha_hora: new Date(Date.now() + 7 * 864e5).toISOString(),
        duracion_min: 60,
        instituto: { nombre: 'Instituto de ejemplo' },
      }
    const zoom = ctx?.zoom ?? 'https://zoom.us/j/0000000000'
    const i: InscripcionCtx = { id: 'prueba', nombre: 'Persona de prueba', email: destino, cancel_token: '00000000-0000-0000-0000-000000000000' }
    const { asunto, html } = await renderizar(tipo, m, i, zoom, plantilla)
    const { error } = await resend().emails.send({ from: remitente(), to: destino, replyTo: process.env.EMAIL_REPLY_TO || undefined, subject: `[PRUEBA] ${asunto}`, html })
    if (error) throw new Error(error.message)
    return { ok: true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

/** Alerta a los administradores cuando una automatización queda bloqueada por falta de enlace. */
export async function enviarAlertaAdmin(masterclassId: string): Promise<boolean> {
  const destinos = adminAlertEmails()
  if (!destinos.length) return false
  const ctx = await cargarMasterclass(masterclassId)
  if (!ctx) return false
  try {
    const i: InscripcionCtx = { id: 'admin', nombre: 'Equipo', email: destinos[0], cancel_token: '' }
    const { asunto, html } = await renderizar('alerta_admin', ctx.m, i, null)
    const { error } = await resend().emails.send({ from: remitente(), to: destinos, subject: asunto, html })
    return !error
  } catch {
    return false
  }
}

/**
 * Reintenta las confirmaciones que fallaron solo por falta de cupo diario (últimos 3 días).
 * Se llama desde el cron; se detiene en cuanto vuelve a faltar cupo.
 */
export async function reenviarConfirmacionesPorCuota(limite = 40): Promise<{ enviados: number; cuota: boolean }> {
  const db = createAdminClient()
  const desde = new Date(Date.now() - 3 * 86400_000).toISOString()
  const { data } = await db
    .from('envios_correo')
    .select('inscripcion_id')
    .eq('tipo', 'confirmacion')
    .eq('estado', 'error')
    .gte('created_at', desde)
    .or('error.ilike.%daily email sending quota%,error.ilike.%cupo diario de env%')
    .limit(limite)
  let enviados = 0
  for (const f of data ?? []) {
    const { data: ya } = await db.from('envios_correo').select('id').eq('inscripcion_id', f.inscripcion_id).eq('tipo', 'confirmacion').eq('estado', 'enviado').limit(1)
    if (ya?.length) continue
    const { data: insc } = await db.from('inscripciones').select('id, nombre, email, cancel_token, masterclass_id, estado').eq('id', f.inscripcion_id).maybeSingle()
    if (!insc || insc.estado !== 'confirmada' || !insc.masterclass_id) continue
    const ctx = await cargarMasterclass(insc.masterclass_id)
    if (!ctx || new Date(ctx.m.fecha_hora).getTime() < Date.now()) continue
    const r = await enviarUno('confirmacion', ctx.m, insc as InscripcionCtx, null, { origen: 'sistema' })
    if (r.ok) enviados++
    else if (esErrorCuota(r.error)) return { enviados, cuota: true }
  }
  return { enviados, cuota: false }
}
