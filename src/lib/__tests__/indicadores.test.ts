import { describe, expect, it } from 'vitest'
import { aplicarFiltros, leerFiltros, pct, rangoPorDefecto, resumir, type FilaConteo } from '../indicadores'

const f = (o: Partial<FilaConteo>): FilaConteo => ({ mes: '2026-11-01', tipo: 'inscrito', instituto_id: 'a', instituto_nombre: 'AGC', masterclass_id: 'm1', masterclass_titulo: 'Implantes', fuente: 'Meta Ads', n: 1, ...o })

describe('indicadores de captación', () => {
  const filas = [
    f({ n: 10 }),
    f({ tipo: 'lead', n: 40 }),
    f({ mes: '2026-12-01', instituto_id: 'h', instituto_nombre: 'Harmony', masterclass_id: 'm2', masterclass_titulo: 'Specialist', fuente: 'Directo / orgánico', n: 5 }),
    f({ mes: '2026-12-01', tipo: 'lead', n: 7, masterclass_id: null, masterclass_titulo: null }),
  ]
  it('rango por defecto: seis meses hasta el actual', () => {
    expect(rangoPorDefecto(new Date('2026-12-09T12:00:00Z'))).toEqual({ desde: '2026-07', hasta: '2026-12' })
    expect(rangoPorDefecto(new Date('2027-02-10T12:00:00Z'))).toEqual({ desde: '2026-09', hasta: '2027-02' })
  })
  it('lee filtros inválidos con valores por defecto y ordena el rango', () => {
    const x = leerFiltros({ desde: '2026-12', hasta: '2026-10', fuente: 'Meta Ads' }, new Date('2026-12-09T12:00:00Z'))
    expect(x).toMatchObject({ desde: '2026-10', hasta: '2026-12', fuente: 'Meta Ads' })
    expect(leerFiltros({ desde: 'abc' }, new Date('2026-12-09T12:00:00Z')).desde).toBe('2026-07')
  })
  it('suma por mes, instituto, masterclass y fuente', () => {
    const r = resumir(filas, { desde: '2026-11', hasta: '2026-12' })
    expect(r.total).toEqual({ inscritos: 15, leads: 47 })
    expect(r.meses).toEqual([
      { mes: '2026-11', inscritos: 10, leads: 40 },
      { mes: '2026-12', inscritos: 5, leads: 7 },
    ])
    expect(r.porInstituto.find((g) => g.etiqueta === 'AGC')).toMatchObject({ inscritos: 10, leads: 47 })
    expect(r.porFuente.find((g) => g.etiqueta === 'Directo / orgánico')).toMatchObject({ inscritos: 5, leads: 0 })
    expect(r.porMasterclass.some((g) => g.etiqueta === 'Sin masterclass')).toBe(true)
  })
  it('filtra por instituto y fuente', () => {
    expect(aplicarFiltros(filas, { desde: '2026-11', hasta: '2026-12', instituto: 'h' })).toHaveLength(1)
    expect(aplicarFiltros(filas, { desde: '2026-11', hasta: '2026-12', fuente: 'Meta Ads' })).toHaveLength(3)
  })
  it('porcentaje', () => {
    expect(pct(1, 4)).toBe(25)
    expect(pct(1, 0)).toBe(0)
  })
})
