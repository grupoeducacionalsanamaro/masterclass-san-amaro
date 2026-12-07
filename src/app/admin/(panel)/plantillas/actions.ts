'use server'

import { render } from '@react-email/render'
import { z } from 'zod'
import { assertAdmin } from '@/lib/auth'
import { audit } from '@/lib/audit'
import { createAdminClient } from '@/lib/supabase/admin'
import { CorreoLayout } from '@/lib/email/Layout'
import { enviarPrueba } from '@/lib/email/envios'
import { renderAsunto, renderCuerpo, validarPlantilla, VARIABLES_EJEMPLO } from '@/lib/templates'

const Tipo = z.enum(['confirmacion', 'recordatorio', 'enlace_acceso', 'sin_cupo', 'cancelacion', 'alerta_admin', 'cambio_fecha', 'personalizado'])
const Datos = z.object({ tipo: Tipo, asunto: z.string().trim().max(300), cuerpo: z.string().trim().max(20000) })

export async function guardarPlantilla(input: { tipo: string; asunto: string; cuerpo: string }): Promise<{ ok: boolean; errores: string[] }> {
  const admin = await assertAdmin()
  const p = Datos.safeParse(input)
  if (!p.success) return { ok: false, errores: ['Datos inválidos'] }
  const errores = validarPlantilla(p.data.asunto, p.data.cuerpo)
  if (errores.length) return { ok: false, errores }
  const db = createAdminClient()
  const { data: antes } = await db.from('plantillas_correo').select('asunto, cuerpo').eq('tipo', p.data.tipo).single()
  const { error } = await db.from('plantillas_correo').update({ asunto: p.data.asunto, cuerpo: p.data.cuerpo, updated_by: admin.id, updated_at: new Date().toISOString() }).eq('tipo', p.data.tipo)
  if (error) return { ok: false, errores: [error.message] }
  await audit({ userId: admin.id, accion: 'editar_plantilla', entidad: 'plantilla', antes, despues: { tipo: p.data.tipo, asunto: p.data.asunto, cuerpo: p.data.cuerpo } })
  return { ok: true, errores: [] }
}

export async function vistaPreviaPlantilla(input: { tipo: string; asunto: string; cuerpo: string }): Promise<{ asunto: string; html: string }> {
  await assertAdmin()
  const p = Datos.parse(input)
  const vars = p.tipo === 'recordatorio' || p.tipo === 'enlace_acceso' || p.tipo === 'personalizado' ? VARIABLES_EJEMPLO : { ...VARIABLES_EJEMPLO, enlace_zoom: undefined }
  const asunto = renderAsunto(p.asunto, vars)
  const html = await render(CorreoLayout({ preview: asunto, bloques: renderCuerpo(p.cuerpo, vars), alerta: p.tipo === 'alerta_admin' }))
  return { asunto, html }
}

export async function pruebaPlantilla(input: { tipo: string; asunto: string; cuerpo: string }): Promise<{ ok: boolean; mensaje: string }> {
  const admin = await assertAdmin()
  const p = Datos.parse(input)
  const errores = validarPlantilla(p.asunto, p.cuerpo)
  if (errores.length) return { ok: false, mensaje: errores.join(' ') }
  const r = await enviarPrueba(p.tipo, null, admin.email, { asunto: p.asunto, cuerpo: p.cuerpo })
  return r.ok ? { ok: true, mensaje: `Prueba enviada a ${admin.email}` } : { ok: false, mensaje: r.error ?? 'No se pudo enviar' }
}
