'use server'

import { after } from 'next/server'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import { posInscripcion, registrarInscripcion } from '@/lib/inscripcion'
import { perfilDesdeSituacion } from '@/lib/perfiles'
import { haIniciado } from '@/lib/time'
import { REGIONES } from '@/lib/formulario'
import { audit } from '@/lib/audit'
import type { EnvioParseado } from '@/lib/jotform'

const Datos = z.object({ token: z.string().uuid(), slug: z.string().min(1).max(200) })

/**
 * Inscribe a un lead con los datos que ya tenemos (sin volver a llenar el formulario).
 * Es idempotente: pulsar dos veces, o reservar desde dos correos, nunca crea dos inscripciones.
 */
export async function reservarCupo(form: FormData) {
  const d = Datos.safeParse({ token: form.get('token'), slug: form.get('slug') })
  if (!d.success) redirect('/')
  const db = createAdminClient()

  const { data: lead } = await db
    .from('leads')
    .select('id, nombre, email, whatsapp, profesion, fuente, campana, baja, ciudad, region')
    .eq('baja_token', d.data.token)
    .maybeSingle()
  const { data: m } = await db.from('masterclasses').select('id, slug, estado, fecha_hora, instituto:institutos(nombre)').eq('slug', d.data.slug).maybeSingle()
  const base = `/reservar/${d.data.token}/${d.data.slug}`
  if (!lead?.email || !m) redirect(base)
  if (m.estado !== 'publicada' || haIniciado(m.fecha_hora)) redirect(`${base}?e=cerrada`)

  // Región y ciudad: las del lead (si el archivo las traía) o las que la persona completa ahora
  const pedida = String(form.get('region') ?? '').trim()
  const ciudadPedida = String(form.get('ciudad') ?? '').trim()
  let region = ((lead.region as string | null) ?? '').trim()
  let ciudad = ((lead.ciudad as string | null) ?? '').trim()
  let extranjero = false
  if (!region) {
    if (pedida === 'Extranjero') extranjero = true
    else if ((REGIONES as readonly string[]).includes(pedida)) region = pedida
    else redirect(`${base}?e=datos`)
  }
  if (!ciudad) {
    if (ciudadPedida.length < 2 || ciudadPedida.length > 100) redirect(`${base}?e=datos`)
    ciudad = ciudadPedida
  }
  if (region !== ((lead.region as string | null) ?? '').trim() || ciudad !== ((lead.ciudad as string | null) ?? '').trim()) {
    await db.from('leads').update({ region: region || (extranjero ? 'Extranjero' : null), ciudad }).eq('id', lead.id)
  }

  const inst = m.instituto as unknown as { nombre: string } | { nombre: string }[] | null
  const envio: EnvioParseado = {
    nombre: (lead.nombre as string | null)?.trim() || 'Sin nombre',
    email: (lead.email as string).trim().toLowerCase(),
    whatsapp: (lead.whatsapp as string | null) ?? '',
    situacion: (lead.profesion as string | null) ?? '',
    perfil: perfilDesdeSituacion(lead.profesion as string | null),
    residencia: extranjero ? 'Extranjero' : 'Chile',
    region: extranjero ? '' : region,
    ciudad,
    masterclassId: m.id as string,
    masterclassSlug: m.slug as string,
    masterclassEtiqueta: '',
    instituto: (Array.isArray(inst) ? inst[0]?.nombre : inst?.nombre) ?? '',
    // Se conserva el origen del lead (p. ej. Meta Ads) para que los indicadores sigan atribuyéndolo bien
    utm: { utm_source: String(lead.fuente ?? ''), utm_medium: 'invitacion_correo', utm_campaign: String(lead.campana ?? ''), utm_content: '' },
    respuestas: { Origen: 'Reserva con un clic desde la invitación por correo (datos del lead importado)' },
  }

  // Mismo identificador para el mismo lead y masterclass: la base lo reconoce como duplicada
  const r = await registrarInscripcion(envio, `lead-${lead.id}-${m.id}`)
  if (!r.ok) redirect(`${base}?e=error`)
  await audit({ accion: 'reserva_desde_invitacion', entidad: 'lead', entidadId: lead.id as string, despues: { masterclass: m.id, resultado: r.data.resultado } })
  after(() => posInscripcion(r.data, { nombre: envio.nombre, email: envio.email }))
  redirect(`/gracias?r=${r.data.resultado}&m=${m.slug}`)
}
