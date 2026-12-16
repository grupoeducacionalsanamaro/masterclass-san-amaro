'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { assertAdmin, assertStaff } from '@/lib/auth'
import { audit } from '@/lib/audit'
import { createAdminClient } from '@/lib/supabase/admin'
import { todasLasFilas } from '@/lib/paginar'
import { limpiarCorreo, sugerirCorreo } from '@/lib/correo'
import { dominioRecibeCorreo } from '@/lib/correo-servidor'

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

export type ResultadoLote = { ok: boolean; error?: string; nuevos: number; duplicados: number; sinAsociar: number; invalidos: number; yaInscritos: number; corregidos: number; correosInvalidos: number }

/** Inserta un lote de hasta 500 filas. Las repetidas (misma persona y mismo destino) se omiten. */
export async function importarLote(input: z.input<typeof Lote>): Promise<ResultadoLote> {
  await assertStaff()
  const vacio = { nuevos: 0, duplicados: 0, sinAsociar: 0, invalidos: 0, yaInscritos: 0, corregidos: 0, correosInvalidos: 0 }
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

  // Leads ya cargados: la misma persona (correo o WhatsApp) no se vuelve a cargar, ni en otro destino
  const prev = await todasLasFilas<{ email: string | null; whatsapp: string | null }>((d, h) => db.from('leads').select('email, whatsapp').range(d, h))
  if (prev.error) return { ok: false, error: prev.error, ...vacio }
  const emailsLeads = new Set(prev.data.map((x) => (x.email ?? '').trim().toLowerCase()).filter(Boolean))
  const telsLeads = new Set(prev.data.map((x) => telClave(x.whatsapp)).filter((x): x is string => Boolean(x)))

  // Correos: se corrigen los errores de tipeo conocidos (gmail.con → gmail.com) y se descartan los que no existen
  let corregidos = 0
  let correosInvalidos = 0
  const dominios = [...new Set(p.data.filas.map((f) => limpiarCorreo(f.email ?? '')).filter((x): x is string => Boolean(x)).map((e) => (sugerirCorreo(e) ?? e).split('@')[1]))]
  const recibe = new Map<string, boolean>()
  await Promise.all(dominios.map(async (d) => recibe.set(d, await dominioRecibeCorreo(d))))

  const ahora = new Date().toISOString()
  let yaInscritos = 0
  let invalidos = 0
  let sinAsociar = 0
  const emailsVistos = new Set<string>()
  const telsVistos = new Set<string>()
  const filas: Record<string, unknown>[] = []
  for (const f of p.data.filas) {
    let email: string | null = null
    const limpio = limpiarCorreo(f.email ?? '')
    if (limpio) {
      const sug = sugerirCorreo(limpio)
      const final = sug ?? limpio
      if (recibe.get(final.split('@')[1]) === false) correosInvalidos++
      else {
        email = final
        if (sug) corregidos++
      }
    } else if (f.email) correosInvalidos++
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
    // Repetidas: ya cargadas antes, o dentro de este mismo archivo (mismo correo o mismo WhatsApp)
    const tk = telClave(f.whatsapp)
    if ((email && (emailsLeads.has(email) || emailsVistos.has(email))) || (tk && (telsLeads.has(tk) || telsVistos.has(tk)))) continue
    if (email) emailsVistos.add(email)
    if (tk) telsVistos.add(tk)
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
  return { ok: true, nuevos, duplicados, sinAsociar, invalidos, yaInscritos, corregidos, correosInvalidos }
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
