'use server'

import { redirect } from 'next/navigation'
import sharp from 'sharp'
import { z } from 'zod'
import { assertAdmin } from '@/lib/auth'
import { audit } from '@/lib/audit'
import { createAdminClient } from '@/lib/supabase/admin'
import { cruces, esUrlZoom, MAX_SALA_ZOOM } from '@/lib/rules'
import { slugUnico, slugify } from '@/lib/slug'
import { fechaHoraCL, fromInputLocal } from '@/lib/time'
import { PERFIL_IDS } from '@/lib/perfiles'
import { sincronizarFormulario } from '@/lib/sync'
import { cargarMasterclass, enviarLote, enviarPrueba, enviarUno, reintentarErrores } from '@/lib/email/envios'

const BUCKET = 'masterclass-imagenes'
const MAX_IMG = 5 * 1024 * 1024

export interface EstadoForm {
  error?: string
  /** Avisos que requieren confirmación explícita (cruce de horarios, cupos > 100) */
  avisos?: string[]
}

const Campos = z.object({
  id: z.string().uuid().optional(),
  instituto_id: z.string().uuid('Elige un instituto'),
  titulo: z.string().trim().min(3, 'El título es muy corto').max(200),
  slug: z.string().trim().max(80).optional(),
  docente: z.string().trim().max(200).optional(),
  descripcion: z.string().trim().max(5000).optional(),
  temario: z.string().trim().max(5000).optional(),
  fecha_hora: z.string().min(1, 'Indica fecha y hora'),
  duracion_min: z.coerce.number().int().min(5, 'Duración mínima 5 min').max(600),
  cupos: z.coerce.number().int().min(1, 'Los cupos deben ser al menos 1').max(10000),
  estado: z.enum(['borrador', 'publicada', 'cerrada', 'archivada']),
  publico: z.array(z.enum(PERFIL_IDS)).min(1, 'Elige al menos un público objetivo'),
})

function flash(url: string, ok?: string, err?: string): never {
  const q = new URLSearchParams()
  if (ok) q.set('ok', ok)
  if (err) q.set('err', err)
  const sep = url.includes('?') ? '&' : '?'
  redirect(`${url}${sep}${q.toString()}`)
}

async function procesarImagen(id: string, file: File): Promise<{ path?: string; error?: string }> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return { error: 'La imagen debe ser JPG, PNG o WebP.' }
  if (file.size > MAX_IMG) return { error: 'La imagen supera los 5 MB.' }
  const buf = Buffer.from(await file.arrayBuffer())
  const meta = await sharp(buf).metadata()
  if (!meta.width || !meta.height || meta.width < 1200 || meta.height < 675) {
    return { error: 'La imagen debe medir al menos 1200×675 px (recomendado 16:9).' }
  }
  const salida = await sharp(buf).rotate().resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer()
  const path = `${id}/${Date.now()}.webp`
  const db = createAdminClient()
  const { error } = await db.storage.from(BUCKET).upload(path, salida, { contentType: 'image/webp', upsert: false })
  if (error) return { error: `No se pudo subir la imagen: ${error.message}` }
  return { path }
}

/** Crear o editar. Devuelve avisos si hace falta confirmación; si todo va bien, redirige. */
export async function guardarMasterclass(form: FormData): Promise<EstadoForm> {
  const admin = await assertAdmin()
  const db = createAdminClient()

  const parsed = Campos.safeParse({
    id: form.get('id') || undefined,
    instituto_id: form.get('instituto_id'),
    titulo: form.get('titulo'),
    slug: form.get('slug') || undefined,
    docente: form.get('docente') || undefined,
    descripcion: form.get('descripcion') || undefined,
    temario: form.get('temario') || undefined,
    fecha_hora: form.get('fecha_hora'),
    duracion_min: form.get('duracion_min'),
    cupos: form.get('cupos'),
    estado: form.get('estado'),
    publico: form.getAll('publico'),
  })
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Datos inválidos' }
  const d = parsed.data

  const fecha = fromInputLocal(d.fecha_hora)
  if (Number.isNaN(fecha.getTime())) return { error: 'Fecha y hora inválidas' }

  // Slug único
  const { data: slugs } = await db.from('masterclasses').select('id, slug')
  const otros = (slugs ?? []).filter((s) => s.id !== d.id).map((s) => s.slug as string)
  let slug = slugify(d.slug ?? '')
  if (slug && otros.includes(slug)) return { error: `El slug "${slug}" ya está en uso.` }
  if (!slug) slug = slugUnico(d.titulo, otros)

  // Avisos que necesitan confirmación explícita
  const confirmado = form.get('confirmar') === '1'
  const avisos: string[] = []
  if (d.cupos > MAX_SALA_ZOOM) avisos.push(`Los cupos (${d.cupos}) superan el máximo de la sala de Zoom (${MAX_SALA_ZOOM} participantes).`)
  if (d.estado !== 'archivada' && d.estado !== 'borrador') {
    const { data: otras } = await db
      .from('masterclasses')
      .select('id, titulo, fecha_hora, duracion_min')
      .in('estado', ['publicada', 'cerrada', 'borrador'])
    const choques = cruces({ id: d.id, fecha_hora: fecha, duracion_min: d.duracion_min }, (otras ?? []) as { id: string; titulo: string; fecha_hora: string; duracion_min: number }[])
    for (const c of choques) avisos.push(`Se cruza con "${c.titulo}" (${fechaHoraCL(c.fecha_hora)}, ${c.duracion_min} min). La sala de Zoom es única.`)
  }
  if (avisos.length && !confirmado) return { avisos }

  // Imagen
  let imagen_path: string | null | undefined
  const archivo = form.get('imagen')
  const idFinal = d.id ?? crypto.randomUUID()
  if (archivo instanceof File && archivo.size > 0) {
    const r = await procesarImagen(idFinal, archivo)
    if (r.error) return { error: r.error }
    imagen_path = r.path
  } else if (form.get('quitar_imagen') === '1') {
    imagen_path = null
  }

  const fila = {
    instituto_id: d.instituto_id,
    titulo: d.titulo,
    slug,
    docente: d.docente ?? null,
    descripcion: d.descripcion ?? null,
    temario: d.temario ?? null,
    fecha_hora: fecha.toISOString(),
    duracion_min: d.duracion_min,
    cupos: d.cupos,
    estado: d.estado,
    publico: d.publico,
    ...(imagen_path !== undefined ? { imagen_path } : {}),
  }

  if (!d.id) {
    const { error } = await db.from('masterclasses').insert({ id: idFinal, ...fila, created_by: admin.id })
    if (error) return { error: error.message }
    await audit({ userId: admin.id, accion: 'crear', entidad: 'masterclass', entidadId: idFinal, despues: fila })
    await sincronizarFormulario(admin.id)
    flash(`/admin/masterclasses/${idFinal}`, 'Masterclass creada')
  }

  const { data: antes } = await db.from('masterclasses').select('*').eq('id', d.id).single()
  if (!antes) return { error: 'La masterclass no existe' }
  const { error } = await db.from('masterclasses').update(fila).eq('id', d.id)
  if (error) return { error: error.message }
  if (imagen_path !== undefined && antes.imagen_path) await db.storage.from(BUCKET).remove([antes.imagen_path])

  const fechaCambio = new Date(antes.fecha_hora).getTime() !== fecha.getTime()
  if (fechaCambio) {
    // Reprograma lo pendiente: las reglas se calculan sobre la nueva fecha (§9.1)
    await db.from('automatizaciones').update({ estado: 'pendiente', alerta_enviada: false }).eq('masterclass_id', d.id).in('estado', ['pendiente', 'bloqueada_sin_enlace'])
  }
  if (d.estado === 'archivada') {
    await db.from('automatizaciones').update({ estado: 'cancelada' }).eq('masterclass_id', d.id).in('estado', ['pendiente', 'bloqueada_sin_enlace'])
  }
  await audit({ userId: admin.id, accion: 'editar', entidad: 'masterclass', entidadId: d.id, antes, despues: fila })
  await sincronizarFormulario(admin.id)

  let aviso = 'Cambios guardados'
  if (fechaCambio) {
    const { count } = await db.from('inscripciones').select('id', { count: 'exact', head: true }).eq('masterclass_id', d.id).eq('estado', 'confirmada')
    if (count) aviso = `Cambios guardados. Cambió la fecha y hay ${count} inscritos: puedes avisarles desde la pestaña "Correos y automatización".`
  }
  flash(`/admin/masterclasses/${d.id}`, aviso)
}

export async function duplicarMasterclass(form: FormData) {
  const admin = await assertAdmin()
  const id = z.string().uuid().parse(form.get('id'))
  const db = createAdminClient()
  const { data: m } = await db.from('masterclasses').select('*').eq('id', id).single()
  if (!m) flash('/admin/masterclasses', undefined, 'No existe la masterclass')
  const { data: slugs } = await db.from('masterclasses').select('slug')
  const nuevoId = crypto.randomUUID()
  const nueva = {
    id: nuevoId,
    instituto_id: m.instituto_id,
    titulo: `${m.titulo} (copia)`,
    slug: slugUnico(`${m.titulo}-copia`, (slugs ?? []).map((s) => s.slug as string)),
    descripcion: m.descripcion,
    temario: m.temario,
    docente: m.docente,
    imagen_path: null as string | null,
    fecha_hora: new Date(new Date(m.fecha_hora).getTime() + 7 * 864e5).toISOString(), // provisoria: el admin elige la nueva
    duracion_min: m.duracion_min,
    cupos: m.cupos,
    publico: m.publico,
    estado: 'borrador',
    created_by: admin.id,
  }
  if (m.imagen_path) {
    const copia = `${nuevoId}/${Date.now()}.webp`
    const { error } = await db.storage.from(BUCKET).copy(m.imagen_path, copia)
    if (!error) nueva.imagen_path = copia
  }
  await db.from('masterclasses').insert(nueva) // sin inscritos y sin enlace de Zoom (§9.1)
  const { data: autos } = await db.from('automatizaciones').select('tipo, minutos_antes, activa, requiere_enlace').eq('masterclass_id', id)
  if (autos?.length) await db.from('automatizaciones').insert(autos.map((a) => ({ ...a, masterclass_id: nuevoId })))
  await audit({ userId: admin.id, accion: 'duplicar', entidad: 'masterclass', entidadId: nuevoId, antes: { origen: id } })
  flash(`/admin/masterclasses/${nuevoId}`, 'Copia creada como borrador. Elige la nueva fecha y hora antes de publicar.')
}

export async function archivarMasterclass(form: FormData) {
  const admin = await assertAdmin()
  const id = z.string().uuid().parse(form.get('id'))
  const db = createAdminClient()
  await db.from('masterclasses').update({ estado: 'archivada' }).eq('id', id)
  await db.from('automatizaciones').update({ estado: 'cancelada' }).eq('masterclass_id', id).in('estado', ['pendiente', 'bloqueada_sin_enlace'])
  await audit({ userId: admin.id, accion: 'archivar', entidad: 'masterclass', entidadId: id })
  await sincronizarFormulario(admin.id)
  flash('/admin/masterclasses', 'Masterclass archivada')
}

export async function eliminarMasterclass(form: FormData) {
  const admin = await assertAdmin()
  const id = z.string().uuid().parse(form.get('id'))
  const confirmacion = String(form.get('confirmacion') ?? '').trim()
  const db = createAdminClient()
  const { data: m } = await db.from('masterclasses').select('*').eq('id', id).single()
  if (!m) flash('/admin/masterclasses', undefined, 'No existe la masterclass')
  if (confirmacion !== m.titulo) flash(`/admin/masterclasses/${id}?tab=datos`, undefined, 'Para eliminar debes escribir el título exacto.')
  const { count } = await db.from('inscripciones').select('id', { count: 'exact', head: true }).eq('masterclass_id', id)
  if (m.imagen_path) await db.storage.from(BUCKET).remove([m.imagen_path])
  const { error } = await db.from('masterclasses').delete().eq('id', id) // cascada: inscritos, envíos, reglas, acceso
  if (error) flash(`/admin/masterclasses/${id}`, undefined, error.message)
  await audit({ userId: admin.id, accion: 'eliminar', entidad: 'masterclass', entidadId: id, antes: { ...m, inscripciones_eliminadas: count ?? 0 } })
  await sincronizarFormulario(admin.id)
  flash('/admin/masterclasses', `Masterclass eliminada (${count ?? 0} inscripciones borradas)`)
}

/* ---------- Acceso Zoom ---------- */

export async function guardarZoom(form: FormData) {
  const admin = await assertAdmin()
  const id = z.string().uuid().parse(form.get('id'))
  const url = String(form.get('zoom_url') ?? '').trim()
  const back = `/admin/masterclasses/${id}?tab=zoom`
  if (url && !esUrlZoom(url)) flash(back, undefined, 'El enlace no parece una URL de Zoom (debe comenzar con https:// y ser de zoom.us).')
  const db = createAdminClient()
  await db.from('masterclass_acceso').upsert({ masterclass_id: id, zoom_url: url || null, actualizado_por: admin.id, updated_at: new Date().toISOString() })
  // Si había envíos bloqueados por falta de enlace, quedan listos para la próxima pasada del cron
  await db.from('automatizaciones').update({ estado: 'pendiente' }).eq('masterclass_id', id).eq('estado', 'bloqueada_sin_enlace')
  await audit({ userId: admin.id, accion: url ? 'cargar_zoom' : 'quitar_zoom', entidad: 'masterclass', entidadId: id, despues: { cargado: Boolean(url) } })
  flash(back, url ? 'Enlace de Zoom guardado' : 'Enlace de Zoom eliminado')
}

/* ---------- Automatizaciones ---------- */

const Auto = z.object({
  id: z.string().uuid(),
  tipo: z.enum(['recordatorio', 'enlace_acceso', 'personalizado']),
  cantidad: z.coerce.number().int().min(1).max(100000),
  unidad: z.enum(['minutos', 'horas', 'dias']),
  requiere_enlace: z.string().optional(),
})

export async function agregarAutomatizacion(form: FormData) {
  const admin = await assertAdmin()
  const p = Auto.safeParse(Object.fromEntries(form))
  const back = `/admin/masterclasses/${String(form.get('id'))}?tab=correos`
  if (!p.success) flash(back, undefined, 'Datos de la regla inválidos')
  const minutos = p.data.cantidad * { minutos: 1, horas: 60, dias: 1440 }[p.data.unidad]
  const db = createAdminClient()
  const { error } = await db.from('automatizaciones').insert({
    masterclass_id: p.data.id,
    tipo: p.data.tipo,
    minutos_antes: minutos,
    requiere_enlace: p.data.tipo === 'enlace_acceso' || p.data.requiere_enlace === 'on',
    activa: true,
  })
  if (error) flash(back, undefined, error.code === '23505' ? 'Esa regla ya existe.' : error.message)
  await audit({ userId: admin.id, accion: 'crear_automatizacion', entidad: 'masterclass', entidadId: p.data.id, despues: { tipo: p.data.tipo, minutos } })
  flash(back, 'Regla agregada')
}

export async function alternarAutomatizacion(form: FormData) {
  const admin = await assertAdmin()
  const id = z.string().uuid().parse(form.get('auto_id'))
  const mc = z.string().uuid().parse(form.get('id'))
  const activa = form.get('activa') === '1'
  const db = createAdminClient()
  await db.from('automatizaciones').update({ activa, ...(activa ? { estado: 'pendiente', alerta_enviada: false } : { estado: 'pausada' }) }).eq('id', id).neq('estado', 'ejecutada')
  await audit({ userId: admin.id, accion: activa ? 'activar_automatizacion' : 'pausar_automatizacion', entidad: 'automatizacion', entidadId: id })
  flash(`/admin/masterclasses/${mc}?tab=correos`, activa ? 'Regla activada' : 'Regla pausada')
}

export async function eliminarAutomatizacion(form: FormData) {
  const admin = await assertAdmin()
  const id = z.string().uuid().parse(form.get('auto_id'))
  const mc = z.string().uuid().parse(form.get('id'))
  await createAdminClient().from('automatizaciones').delete().eq('id', id)
  await audit({ userId: admin.id, accion: 'eliminar_automatizacion', entidad: 'automatizacion', entidadId: id })
  flash(`/admin/masterclasses/${mc}?tab=correos`, 'Regla eliminada')
}

/* ---------- Envíos manuales ---------- */

export interface ResultadoManual {
  ok: boolean
  mensaje: string
}

const Envio = z.object({
  id: z.string().uuid(),
  tipo: z.enum(['recordatorio', 'enlace_acceso', 'personalizado']),
  ids: z.array(z.string().uuid()).optional(),
  reenvio: z.boolean().optional(),
  /** Texto propio de este envío (solo mensaje personalizado) */
  asunto: z.string().max(300).optional(),
  cuerpo: z.string().max(20000).optional(),
})

export async function enviarManual(input: z.infer<typeof Envio>): Promise<ResultadoManual> {
  const admin = await assertAdmin()
  const p = Envio.safeParse(input)
  if (!p.success) return { ok: false, mensaje: 'Datos inválidos' }
  const plantilla = p.data.tipo === 'personalizado' && p.data.asunto !== undefined && p.data.cuerpo !== undefined ? { asunto: p.data.asunto, cuerpo: p.data.cuerpo } : undefined
  const r = await enviarLote(p.data.id, p.data.tipo, p.data.ids?.length ? p.data.ids : null, { origen: 'manual', userId: admin.id, reenvio: p.data.reenvio, plantilla })
  await audit({ userId: admin.id, accion: 'enviar_correo', entidad: 'masterclass', entidadId: p.data.id, despues: { tipo: p.data.tipo, reenvio: Boolean(p.data.reenvio), ...(plantilla ? { asunto: plantilla.asunto } : {}), ...r } })
  if (r.detalle) return { ok: false, mensaje: r.detalle }
  return {
    ok: r.errores === 0,
    mensaje: `Enviados: ${r.enviados}. Omitidos (ya recibieron este correo): ${r.omitidos}. Con error: ${r.errores}.`,
  }
}

export async function enviarPruebaManual(input: {
  id: string
  tipo: 'recordatorio' | 'enlace_acceso' | 'confirmacion' | 'personalizado'
  asunto?: string
  cuerpo?: string
}): Promise<ResultadoManual> {
  const admin = await assertAdmin()
  const plantilla = input.asunto !== undefined && input.cuerpo !== undefined ? { asunto: input.asunto.slice(0, 300), cuerpo: input.cuerpo.slice(0, 20000) } : undefined
  const r = await enviarPrueba(input.tipo, input.id, admin.email, plantilla)
  return r.ok ? { ok: true, mensaje: `Prueba enviada a ${admin.email}` } : { ok: false, mensaje: r.error ?? 'No se pudo enviar' }
}

export async function reintentarFallidos(form: FormData) {
  const admin = await assertAdmin()
  const id = z.string().uuid().parse(form.get('id'))
  const r = await reintentarErrores(id, admin.id)
  await audit({ userId: admin.id, accion: 'reintentar_envios', entidad: 'masterclass', entidadId: id, despues: r })
  flash(`/admin/masterclasses/${id}?tab=correos`, `Reintento: ${r.enviados} enviados, ${r.errores} con error`)
}

/** Aviso de cambio de fecha/hora a los inscritos confirmados */
export async function avisarCambioFecha(form: FormData) {
  const admin = await assertAdmin()
  const id = z.string().uuid().parse(form.get('id'))
  const db = createAdminClient()
  const ctx = await cargarMasterclass(id)
  if (!ctx) flash('/admin/masterclasses', undefined, 'No existe la masterclass')
  const { data: inscritos } = await db.from('inscripciones').select('id, nombre, email, cancel_token').eq('masterclass_id', id).eq('estado', 'confirmada')
  let ok = 0
  for (const i of inscritos ?? []) {
    const r = await enviarUno('cambio_fecha', ctx.m, i, null, { origen: 'manual', userId: admin.id, reenvio: true })
    if (r.ok) ok++
    await new Promise((res) => setTimeout(res, 550))
  }
  await audit({ userId: admin.id, accion: 'enviar_correo', entidad: 'masterclass', entidadId: id, despues: { tipo: 'cambio_fecha', enviados: ok } })
  flash(`/admin/masterclasses/${id}?tab=correos`, `Aviso de cambio de fecha enviado a ${ok} inscritos`)
}

export async function sincronizarManual(form: FormData) {
  const admin = await assertAdmin()
  const volver = String(form.get('volver') || '/admin/masterclasses')
  const r = await sincronizarFormulario(admin.id)
  flash(volver.startsWith('/admin') ? volver : '/admin/masterclasses', r.ok ? 'Formulario de Jotform sincronizado' : undefined, r.ok ? undefined : `No se pudo sincronizar: ${r.error}`)
}
