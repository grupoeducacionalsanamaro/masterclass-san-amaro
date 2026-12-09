'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { assertAdmin } from '@/lib/auth'
import { audit } from '@/lib/audit'
import { createAdminClient } from '@/lib/supabase/admin'
import { resumir, type FilaConteo } from '@/lib/indicadores'

/** Guarda una foto del consolidado del mes (respaldo para medir resultados de marketing). Se puede volver a guardar. */
export async function guardarCierre(form: FormData): Promise<void> {
  const admin = await assertAdmin()
  const mes = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).safeParse(form.get('mes'))
  if (!mes.success) return
  const db = createAdminClient()
  const { data, error } = await db.rpc('indicadores', { p_desde: `${mes.data}-01`, p_hasta: `${mes.data}-01` })
  if (error) return
  const filas = (data ?? []) as FilaConteo[]
  const r = resumir(filas, { desde: mes.data, hasta: mes.data })
  const detalle = {
    por_instituto: r.porInstituto.map((g) => ({ nombre: g.etiqueta, inscritos: g.inscritos, leads: g.leads })),
    por_masterclass: r.porMasterclass.map((g) => ({ titulo: g.etiqueta, instituto: g.extra ?? '', inscritos: g.inscritos, leads: g.leads })),
    por_fuente: r.porFuente.map((g) => ({ fuente: g.etiqueta, inscritos: g.inscritos, leads: g.leads })),
  }
  await db.from('cierres_mensuales').upsert({
    mes: `${mes.data}-01`,
    inscritos: r.total.inscritos,
    leads: r.total.leads,
    detalle,
    cerrado_por: admin.id,
    created_at: new Date().toISOString(),
  })
  await audit({ userId: admin.id, accion: 'guardar_cierre_mensual', entidad: 'cierre_mensual', despues: { mes: mes.data, ...r.total } })
  revalidatePath('/admin/indicadores')
}
