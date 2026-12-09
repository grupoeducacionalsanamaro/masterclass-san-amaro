import { getAdmin } from '@/lib/auth'
import { audit } from '@/lib/audit'
import { createClient } from '@/lib/supabase/server'
import { crearCsv, respuestaCsv } from '@/lib/csv'
import { aplicarFiltros, leerFiltros, type FilaConteo } from '@/lib/indicadores'
import { etiquetaMes, mesesEntre } from '@/lib/leads'
import { todasLasFilas } from '@/lib/paginar'
import { fechaHoraCL } from '@/lib/time'

export const dynamic = 'force-dynamic'

interface Fila {
  tipo: string
  fecha: string
  mes: string
  nombre: string | null
  email: string | null
  whatsapp: string | null
  profesion: string | null
  masterclass_titulo: string | null
  instituto_nombre: string | null
  fuente: string
  campana: string | null
  ya_inscrito: boolean
}

/**
 * Exportaciones para Marketing y el equipo comercial (CSV que abre Excel):
 *  - base:    todos los registros de captación (inscritos + leads) con sus filtros
 *  - leads:   solo los leads importados
 *  - inscritos: solo los inscritos a masterclass
 *  - mensual: registro mensual agrupado por instituto, masterclass y fuente
 */
export async function GET(req: Request) {
  const admin = await getAdmin()
  if (!admin) return new Response('No autorizado', { status: 401 })
  const sp = Object.fromEntries(new URL(req.url).searchParams)
  const tipo = ['base', 'leads', 'inscritos', 'mensual'].includes(sp.tipo ?? '') ? (sp.tipo as string) : 'base'
  const f = leerFiltros(sp)
  const supabase = await createClient()

  if (tipo === 'mensual') {
    const { data, error } = await supabase.rpc('indicadores', { p_desde: `${f.desde}-01`, p_hasta: `${f.hasta}-01` })
    if (error) return new Response(error.message, { status: 500 })
    const filas = aplicarFiltros(((data ?? []) as FilaConteo[]).map((r) => ({ ...r, n: Number(r.n) })), f)
    // Una fila por mes + instituto + masterclass + fuente con sus dos columnas de conteo
    const m = new Map<string, { mes: string; inst: string; mc: string; fuente: string; ins: number; led: number }>()
    for (const r of filas) {
      const k = [r.mes, r.instituto_id, r.masterclass_id, r.fuente].join('|')
      const x = m.get(k) ?? { mes: r.mes.slice(0, 7), inst: r.instituto_nombre ?? 'Sin instituto', mc: r.masterclass_titulo ?? 'Sin masterclass', fuente: r.fuente, ins: 0, led: 0 }
      if (r.tipo === 'inscrito') x.ins += r.n
      else x.led += r.n
      m.set(k, x)
    }
    const orden = mesesEntre(f.desde, f.hasta)
    const lista = [...m.values()].sort((a, b) => orden.indexOf(a.mes) - orden.indexOf(b.mes) || a.inst.localeCompare(b.inst) || a.mc.localeCompare(b.mc))
    await audit({ userId: admin.id, accion: 'exportar_csv', entidad: 'indicadores_mensual', despues: { filtros: f, filas: lista.length } })
    return respuestaCsv(
      crearCsv(['Mes', 'Línea de negocio (instituto)', 'Masterclass', 'Fuente', 'Inscritos', 'Leads', 'Total'], lista.map((x) => [etiquetaMes(x.mes), x.inst, x.mc, x.fuente, x.ins, x.led, x.ins + x.led])),
      'registro-mensual',
    )
  }

  const desde = new Date(`${f.desde}-01T00:00:00-03:00`).toISOString()
  const [a, mm] = f.hasta.split('-').map(Number)
  const hasta = new Date(`${mm === 12 ? a + 1 : a}-${String(mm === 12 ? 1 : mm + 1).padStart(2, '0')}-01T00:00:00-03:00`).toISOString()
  const { data, error } = await todasLasFilas<Fila>((d, h) => {
    let q = supabase
      .from('captacion')
      .select('tipo, fecha, mes, nombre, email, whatsapp, profesion, masterclass_titulo, instituto_nombre, fuente, campana, ya_inscrito')
      .order('fecha', { ascending: false })
      .order('id')
    // Sin rango en la dirección (p. ej. desde la lista de leads) se exporta todo el historial
    if (sp.desde || sp.hasta) q = q.gte('fecha', desde).lt('fecha', hasta)
    if (tipo === 'leads') q = q.eq('tipo', 'lead')
    if (tipo === 'inscritos') q = q.eq('tipo', 'inscrito')
    if (f.instituto) q = q.eq('instituto_id', f.instituto)
    if (f.fuente) q = q.eq('fuente', f.fuente)
    if (sp.sin === '1') q = q.is('instituto_id', null)
    if (sp.q) {
      const t = sp.q.replace(/[%,()*]/g, ' ').trim()
      if (t) q = q.or(`nombre.ilike.%${t}%,email.ilike.%${t}%`)
    }
    return q.range(d, h) as unknown as PromiseLike<{ data: Fila[] | null; error: { message: string } | null }>
  })
  if (error) return new Response(error, { status: 500 })

  await audit({ userId: admin.id, accion: 'exportar_csv', entidad: `captacion_${tipo}`, despues: { filtros: f, filas: data.length } })
  const cab = ['Tipo', 'Nombre', 'Correo', 'WhatsApp', 'Profesión / instituto (archivo)', 'Línea de negocio (instituto)', 'Masterclass', 'Fuente', 'Campaña', 'Mes', 'Fecha', 'Ya inscrito a una masterclass']
  const filas = data.map((x) => [
    x.tipo === 'lead' ? 'Lead' : 'Inscrito',
    x.nombre,
    x.email,
    x.whatsapp,
    x.profesion,
    x.instituto_nombre,
    x.masterclass_titulo,
    x.fuente,
    x.campana,
    etiquetaMes(x.mes.slice(0, 7)),
    fechaHoraCL(x.fecha),
    x.ya_inscrito ? 'Sí' : 'No',
  ])
  return respuestaCsv(crearCsv(cab, filas), tipo === 'base' ? 'captacion' : tipo)
}
