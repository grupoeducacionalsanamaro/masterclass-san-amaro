'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { assertAdmin, assertStaff } from '@/lib/auth'
import { audit } from '@/lib/audit'
import { createAdminClient } from '@/lib/supabase/admin'
import { todasLasFilas } from '@/lib/paginar'

const soloDigitos = (s: string | null | undefined) => (s ?? '').replace(/\D/g, '')
/** Últimos 9 dígitos: iguala +56 9 1234 5678 con 912345678 */
const telClave = (s: string | null | undefined) => {
  const d = soloDigitos(s)
  return d.length >= 8 ? d.slice(-9) : null
}

const Inicio = z.object({ archivo: z.string().trim().min(1).max(200), fuente: z.string().trim().min(1).max(60) })

/** Crea el registro de la importación (queda como respaldo de qué archivo se cargó y cuándo). */
export async function iniciarImportacion(input: { archivo: string; fuente: string }): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const admin = await assertStaff()
  const p = Inicio.safeParse(input)
  if (!p.success) return { ok: false, error: 'Faltan datos de la importación' }
  const db = createAdminClient()
  const { data, error } = await db.from('lead_importaciones').insert({ archivo: p.data.archivo, fuente: p.data.fuente, created_by: admin.id }).select('id').single()
  if (error || !data) return { ok: false, error: error?.message ?? 'No se pudo crear la importación' }
  return { ok: true, id: data.id as string }
}

const Fila = z.object({
  nombre: z.string().trim().max(200).nullable(),
  email: z.string().trim().toLowerCase().max(200).nullable(),
  whatsapp: z.string().trim().max(40).nullable(),
  profesion: z.string().trim().max(300).nullable(),
  origen: z.string().trim().max(300).nullable(),
  campana: z.string().trim().max(300).nullable(),
  ciudad: z.string().trim().max(120).nullable().optional(),
  region: z.string().trim().max(120).nullable().optional(),
  fecha: z.string().max(40).nullable(),
  masterclass_id: z.string().uuid().nullable(),
  instituto_id: z.string().uuid().nullable(),
})
const Lote = z.object({ importacionId: z.string().uuid(), filas: z.array(Fila).min(1).max(500) })

export type ResultadoLote = { ok: boolean; error?: string; nuevos: number; duplicados: number; sinAsociar: number; invalidos: number; yaInscritos: number }

/** Inserta un lote de hasta 500 filas. Las repetidas (misma persona y mismo destino) se omiten. */
export async function importarLote(input: z.input<typeof Lote>): Promise<ResultadoLote> {
  await assertStaff()
  const vacio = { nuevos: 0, duplicados: 0, sinAsociar: 0, invalidos: 0, yaInscritos: 0 }
  const p = Lote.safeParse(input)
  if (!p.success) return { ok: false, error: 'Lote inválido', ...vacio }
  const db = createAdminClient()

  const { data: imp } = await db.from('lead_importaciones').select('id, fuente, total, nuevos, duplicados, sin_asociar, ya_inscritos').eq('id', p.data.importacionId).single()
  if (!imp) return { ok: false, error: 'La importación no existe', ...vacio }

  // El instituto siempre se deriva de la masterclass elegida (así nunca quedan inconsistentes)
  const idsMc = [...new Set(p.data.filas.map((f) => f.masterclass_id).filter((x): x is string => Boolean(x)))]
  const instDeMc = new Map<string, string>()
  if (idsMc.length) {
    const { data } = await db.from('masterclasses').select('id, instituto_id').in('id', idsMc)
    for (const m of data ?? []) instDeMc.set(m.id as string, m.instituto_id as string)
  }

  // Personas ya inscritas (mismo correo o WhatsApp): no se guardan como leads para no duplicar
  const insc = await todasLasFilas<{ email: string | null; whatsapp: string | null }>((d, h) =>
    db.from('inscripciones').select('email, whatsapp').eq('estado', 'confirmada').range(d, h),
  )
  if (insc.error) return { ok: false, error: insc.error, ...vacio }
  const emailsInscritos = new Set(insc.data.map((x) => (x.email ?? '').trim().toLowerCase()).filter(Boolean))
  const telsInscritos = new Set(insc.data.map((x) => telClave(x.whatsapp)).filter((x): x is string => Boolean(x)))

  const ahora = new Date().toISOString()
  let yaInscritos = 0
  let invalidos = 0
  let sinAsociar = 0
  const vistos = new Set<string>()
  const filas: Record<string, unknown>[] = []
  for (const f of p.data.filas) {
    const email = f.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email) ? f.email : null
    if (!email && !f.whatsapp) {
      invalidos++
      continue
    }
    if ((email && emailsInscritos.has(email)) || (telClave(f.whatsapp) && telsInscritos.has(telClave(f.whatsapp)!))) {
      yaInscritos++
      continue
    }
    const mcOk = f.masterclass_id && instDeMc.has(f.masterclass_id) ? f.masterclass_id : null
    const instituto_id = mcOk ? instDeMc.get(mcOk)! : f.instituto_id
    if (!mcOk && !instituto_id) sinAsociar++
    // Repetidas dentro del mismo lote (el índice único solo las ve entre lotes)
    const clave = `${email ?? f.whatsapp}|${mcOk ?? instituto_id ?? ''}`.toLowerCase()
    if (vistos.has(clave)) continue
    vistos.add(clave)
    const fecha = f.fecha && !isNaN(new Date(f.fecha).getTime()) ? new Date(f.fecha).toISOString() : ahora
    filas.push({
      importacion_id: imp.id,
      nombre: f.nombre || null,
      email,
      whatsapp: f.whatsapp || null,
      profesion: f.profesion || null,
      origen_texto: f.origen || null,
      campana: f.campana || null,
      ciudad: f.ciudad || null,
      region: f.region || null,
      fuente: imp.fuente,
      masterclass_id: mcOk,
      instituto_id,
      fecha_lead: fecha,
    })
  }

  let nuevos = 0
  if (filas.length) {
    const { data, error } = await db.from('leads').upsert(filas, { onConflict: 'clave', ignoreDuplicates: true }).select('id')
    if (error) return { ok: false, error: error.message, ...vacio }
    nuevos = data?.length ?? 0
  }
  const duplicados = p.data.filas.length - invalidos - yaInscritos - nuevos

  await db
    .from('lead_importaciones')
    .update({
      total: (imp.total as number) + p.data.filas.length,
      nuevos: (imp.nuevos as number) + nuevos,
      duplicados: (imp.duplicados as number) + duplicados,
      sin_asociar: (imp.sin_asociar as number) + sinAsociar,
      ya_inscritos: ((imp.ya_inscritos as number) ?? 0) + yaInscritos,
    })
    .eq('id', imp.id)
  return { ok: true, nuevos, duplicados, sinAsociar, invalidos, yaInscritos }
}

export async function finalizarImportacion(id: string): Promise<void> {
  const admin = await assertStaff()
  const db = createAdminClient()
  const { data } = await db.from('lead_importaciones').select('archivo, fuente, total, nuevos, duplicados, sin_asociar').eq('id', id).single()
  await audit({ userId: admin.id, accion: 'importar_leads', entidad: 'lead_importacion', entidadId: id, despues: data })
  revalidatePath('/admin/leads')
  revalidatePath('/admin/indicadores')
}

/** Deshace una importación completa (borra el archivo cargado y sus leads). */
export async function eliminarImportacion(form: FormData): Promise<void> {
  const admin = await assertAdmin()
  const id = z.string().uuid().safeParse(form.get('id'))
  if (!id.success) return
  const db = createAdminClient()
  const { data: antes } = await db.from('lead_importaciones').select('archivo, fuente, total, nuevos').eq('id', id.data).single()
  await db.from('lead_importaciones').delete().eq('id', id.data)
  await audit({ userId: admin.id, accion: 'eliminar_importacion_leads', entidad: 'lead_importacion', entidadId: id.data, antes })
  revalidatePath('/admin/leads')
  revalidatePath('/admin/indicadores')
}
