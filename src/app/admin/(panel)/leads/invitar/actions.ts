'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { assertAdmin } from '@/lib/auth'
import { audit } from '@/lib/audit'
import { enviarInvitaciones, enviarPrueba, leadsInvitables, TAMANO_LOTE_INVITACION, type FiltroInvitacion } from '@/lib/email/invitaciones'

const Filtro = z.object({
  instituto: z.string().uuid().optional(),
  importacion: z.string().uuid().optional(),
  fuente: z.string().max(80).optional(),
  reinvitar: z.boolean().optional(),
  masterclasses: z.array(z.string().uuid()).max(100).optional(),
})
const Textos = z.object({ asunto: z.string().trim().min(1).max(200), intro: z.string().trim().min(1).max(3000) })

/** Lista (solo ids) de quienes recibirían la invitación con estos filtros. */
export async function prepararInvitacion(filtro: FiltroInvitacion): Promise<{ ok: true; ids: string[]; lote: number } | { ok: false; error: string }> {
  await assertAdmin()
  const f = Filtro.safeParse(filtro)
  if (!f.success) return { ok: false, error: 'Filtros no válidos' }
  const { elegibles } = await leadsInvitables(f.data)
  return { ok: true, ids: elegibles.map((l) => l.id), lote: TAMANO_LOTE_INVITACION }
}

export async function enviarLoteInvitacion(input: { ids: string[]; filtro: FiltroInvitacion; asunto: string; intro: string }) {
  const admin = await assertAdmin()
  const f = Filtro.safeParse(input.filtro)
  const t = Textos.safeParse({ asunto: input.asunto, intro: input.intro })
  const ids = z.array(z.string().uuid()).min(1).max(TAMANO_LOTE_INVITACION).safeParse(input.ids)
  if (!f.success || !t.success || !ids.success) return { enviados: 0, errores: 0, omitidos: 0, detalle: 'Datos no válidos' }
  const r = await enviarInvitaciones(ids.data, f.data, t.data.asunto, t.data.intro)
  if (r.enviados) await audit({ userId: admin.id, accion: 'invitar_leads', entidad: 'lead', despues: { enviados: r.enviados, asunto: t.data.asunto, filtro: f.data } })
  revalidatePath('/admin/leads')
  return r
}

export async function enviarPruebaInvitacion(input: { destino: string; instituto: string; asunto: string; intro: string; masterclasses?: string[] }): Promise<{ ok: boolean; error?: string }> {
  await assertAdmin()
  const p = z
    .object({ destino: z.string().trim().email(), instituto: z.string().uuid() })
    .merge(Textos)
    .extend({ masterclasses: z.array(z.string().uuid()).max(100).optional() })
    .safeParse(input)
  if (!p.success) return { ok: false, error: 'Revisa el correo de destino, el instituto y los textos.' }
  return enviarPrueba(p.data.destino, p.data.instituto, p.data.asunto, p.data.intro, p.data.masterclasses)
}
