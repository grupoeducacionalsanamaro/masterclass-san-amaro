import { describe, expect, it } from 'vitest'
import { decodificarTexto, detectarColumnas, etiquetaMes, institutoDeTexto, limpiarEmail, limpiarTelefono, mesesEntre, mesChile, parsearCsv, parsearFecha, regionDeTexto, sugerirDestino, valoresDistintos } from '../leads'

const INSTITUTOS = [
  { id: 'i-agc', nombre: 'AGC | Instituto Superior de Odontología.' },
  { id: 'i-har', nombre: 'HARMONY | Instituto Internacional.' },
  { id: 'i-sim', nombre: 'SIMETRÍA | Academia de Enfermería Dermoestética.' },
]
const futuro = '2027-03-01T22:00:00Z'
const MCS = [
  { id: 'm-spec', titulo: 'The Specialist', instituto_id: 'i-har', fecha_hora: futuro, estado: 'publicada' },
  { id: 'm-a1', titulo: 'Implantes hoy', instituto_id: 'i-agc', fecha_hora: futuro, estado: 'publicada' },
  { id: 'm-a2', titulo: 'Estética dental', instituto_id: 'i-agc', fecha_hora: futuro, estado: 'publicada' },
]
const ahora = new Date('2026-12-09T12:00:00Z')

describe('lectura de archivos', () => {
  it('lee CSV con comillas, comas y saltos dentro de una celda', () => {
    const t = parsearCsv('nombre,email,nota\n"Ana, la mejor",ana@x.cl,"línea1\nlínea2"\nLuis,luis@x.cl,ok\n')
    expect(t.cabecera).toEqual(['nombre', 'email', 'nota'])
    expect(t.filas).toHaveLength(2)
    expect(t.filas[0]).toEqual(['Ana, la mejor', 'ana@x.cl', 'línea1\nlínea2'])
  })
  it('detecta punto y coma y tabulador', () => {
    expect(parsearCsv('a;b\n1;2').filas[0]).toEqual(['1', '2'])
    expect(parsearCsv('a\tb\n1\t2').filas[0]).toEqual(['1', '2'])
  })
  it('decodifica UTF-16 con BOM (formato de Meta)', () => {
    const txt = 'nombre\tprofesión\nAna\tOdontóloga'
    const buf = new Uint8Array(2 + txt.length * 2)
    buf[0] = 0xff
    buf[1] = 0xfe
    for (let i = 0; i < txt.length; i++) {
      buf[2 + i * 2] = txt.charCodeAt(i) & 0xff
      buf[3 + i * 2] = txt.charCodeAt(i) >> 8
    }
    expect(decodificarTexto(buf.buffer)).toBe(txt)
  })
})

describe('columnas, correos, teléfonos y fechas', () => {
  it('detecta las columnas típicas de un formulario de Meta', () => {
    const c = detectarColumnas(['id', 'created_time', 'campaign_name', '¿cuál_es_tu_profesión_e_instituto_de_interés?', 'full_name', 'email', 'phone_number'])
    expect(c).toMatchObject({ fecha: 1, campana: 2, asociacion: 3, nombre: 4, email: 5, telefono: 6 })
  })
  it('limpia correo y teléfono', () => {
    expect(limpiarEmail(' Ana@Mail.COM ')).toBe('ana@mail.com')
    expect(limpiarEmail('no-es-correo')).toBeNull()
    expect(limpiarTelefono('p:+56 9 1234 5678')).toBe('+56912345678')
    expect(limpiarTelefono('123')).toBeNull()
  })
  it('entiende fechas ISO y dd/mm/aaaa', () => {
    expect(parsearFecha('2026-11-03T10:15:00-03:00')?.toISOString()).toBe('2026-11-03T13:15:00.000Z')
    expect(parsearFecha('03/11/2026')?.getUTCMonth()).toBe(10)
    expect(parsearFecha('basura')).toBeNull()
  })
  it('meses en hora de Chile y etiquetas', () => {
    // 1 de enero 01:00 UTC aún es 31 de diciembre en Chile (UTC-3)
    expect(mesChile(new Date('2027-01-01T01:00:00Z'))).toBe('2026-12')
    expect(etiquetaMes('2026-12')).toBe('dic 2026')
    expect(mesesEntre('2026-11', '2027-02')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02'])
  })
})

describe('asociación a instituto y masterclass', () => {
  it('reconoce el instituto por su marca dentro del texto', () => {
    expect(institutoDeTexto('Odontólogo - AGC', INSTITUTOS)?.id).toBe('i-agc')
    expect(institutoDeTexto('Enfermera · Simetria', INSTITUTOS)?.id).toBe('i-sim')
    expect(institutoDeTexto('Kinesiólogo', INSTITUTOS)).toBeNull()
  })
  it('una masterclass nombrada gana sobre el instituto', () => {
    expect(sugerirDestino('Médico - The Specialist', INSTITUTOS, MCS, ahora)).toEqual({ masterclassId: 'm-spec', institutoId: 'i-har' })
  })
  it('instituto con una sola masterclass vigente: la asocia', () => {
    expect(sugerirDestino('Cirujano · Harmony', INSTITUTOS, MCS, ahora)).toEqual({ masterclassId: 'm-spec', institutoId: 'i-har' })
  })
  it('instituto con varias masterclass: queda a nivel instituto', () => {
    expect(sugerirDestino('Odontólogo - AGC', INSTITUTOS, MCS, ahora)).toEqual({ masterclassId: null, institutoId: 'i-agc' })
  })
  it('sin coincidencia: sin asociar', () => {
    expect(sugerirDestino('Nutricionista', INSTITUTOS, MCS, ahora)).toEqual({ masterclassId: null, institutoId: null })
    expect(sugerirDestino('', INSTITUTOS, MCS, ahora)).toEqual({ masterclassId: null, institutoId: null })
  })
  it('cuenta los valores distintos de una columna', () => {
    const v = valoresDistintos([['a', 'AGC'], ['b', 'AGC'], ['c', 'Harmony']], 1)
    expect(v).toEqual([{ valor: 'AGC', n: 2 }, { valor: 'Harmony', n: 1 }])
  })
})

describe('regionDeTexto', () => {
  it('reconoce regiones escritas de distintas formas', () => {
    expect(regionDeTexto('RM')).toBe('Metropolitana de Santiago')
    expect(regionDeTexto('Región Metropolitana')).toBe('Metropolitana de Santiago')
    expect(regionDeTexto('valparaiso')).toBe('Valparaíso')
    expect(regionDeTexto('Biobio')).toBe('Biobío')
    expect(regionDeTexto('O’Higgins')).toContain('Higgins')
    expect(regionDeTexto('Narnia')).toBeNull()
    expect(regionDeTexto('')).toBeNull()
  })
  it('detecta las columnas de ciudad y región de Meta', () => {
    const c = detectarColumnas(['full_name', 'email', 'phone_number', 'city', 'state'])
    expect(c.ciudad).toBe(3)
    expect(c.region).toBe(4)
  })
})
