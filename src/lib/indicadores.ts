// Cálculo de indicadores de captación a partir de los conteos agrupados que entrega la función SQL indicadores().
import { mesChile, mesesEntre } from './leads'

export interface FilaConteo {
  mes: string // aaaa-mm-dd (primer día del mes)
  tipo: 'inscrito' | 'lead'
  instituto_id: string | null
  instituto_nombre: string | null
  masterclass_id: string | null
  masterclass_titulo: string | null
  fuente: string
  n: number
}

export interface FiltrosIndicadores {
  desde: string // aaaa-mm
  hasta: string // aaaa-mm
  instituto?: string
  fuente?: string
}

export interface Conteo {
  inscritos: number
  leads: number
}

export interface Grupo extends Conteo {
  clave: string
  etiqueta: string
  extra?: string
}

const vacio = (): Conteo => ({ inscritos: 0, leads: 0 })

/** Últimos 6 meses terminando en el mes actual (hora de Chile). */
export function rangoPorDefecto(hoy = new Date()): { desde: string; hasta: string } {
  const hasta = mesChile(hoy)
  let [a, m] = hasta.split('-').map(Number)
  m -= 5
  while (m < 1) {
    m += 12
    a--
  }
  return { desde: `${a}-${String(m).padStart(2, '0')}`, hasta }
}

const MES_OK = /^\d{4}-(0[1-9]|1[0-2])$/

export function leerFiltros(sp: Record<string, string | undefined>, hoy = new Date()): FiltrosIndicadores {
  const def = rangoPorDefecto(hoy)
  let desde = sp.desde && MES_OK.test(sp.desde) ? sp.desde : def.desde
  let hasta = sp.hasta && MES_OK.test(sp.hasta) ? sp.hasta : def.hasta
  if (desde > hasta) [desde, hasta] = [hasta, desde]
  // Tope de 5 años para no pedir rangos absurdos
  if (mesesEntre(desde, hasta).length > 60) desde = mesesEntre(desde, hasta).at(-60)!
  return { desde, hasta, instituto: sp.instituto || undefined, fuente: sp.fuente || undefined }
}

export function aplicarFiltros(filas: FilaConteo[], f: FiltrosIndicadores): FilaConteo[] {
  return filas.filter((r) => (!f.instituto || r.instituto_id === f.instituto) && (!f.fuente || r.fuente === f.fuente))
}

function sumar(c: Conteo, r: FilaConteo) {
  if (r.tipo === 'inscrito') c.inscritos += Number(r.n)
  else c.leads += Number(r.n)
}

function agruparPor(filas: FilaConteo[], clave: (r: FilaConteo) => { k: string; e: string; x?: string }): Grupo[] {
  const m = new Map<string, Grupo>()
  for (const r of filas) {
    const { k, e, x } = clave(r)
    let g = m.get(k)
    if (!g) {
      g = { clave: k, etiqueta: e, extra: x, ...vacio() }
      m.set(k, g)
    }
    sumar(g, r)
  }
  return [...m.values()].sort((a, b) => b.inscritos + b.leads - (a.inscritos + a.leads))
}

export function resumir(filas: FilaConteo[], f: FiltrosIndicadores) {
  const total = vacio()
  for (const r of filas) sumar(total, r)
  const meses = mesesEntre(f.desde, f.hasta).map((mes) => {
    const c = vacio()
    for (const r of filas) if (r.mes.slice(0, 7) === mes) sumar(c, r)
    return { mes, ...c }
  })
  return {
    total,
    meses,
    porInstituto: agruparPor(filas, (r) => ({ k: r.instituto_id ?? '—', e: r.instituto_nombre ?? 'Sin instituto' })),
    porMasterclass: agruparPor(filas, (r) => ({ k: r.masterclass_id ?? `i:${r.instituto_id ?? '—'}`, e: r.masterclass_titulo ?? 'Sin masterclass', x: r.instituto_nombre ?? '' })),
    porFuente: agruparPor(filas, (r) => ({ k: r.fuente, e: r.fuente })),
  }
}

/** Porcentaje entero de `parte` sobre `todo` (0 si no hay datos). */
export function pct(parte: number, todo: number): number {
  return todo > 0 ? Math.round((parte / todo) * 100) : 0
}
