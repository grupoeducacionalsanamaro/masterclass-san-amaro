import { describe, expect, it } from 'vitest'
import { etiquetasMasterclass, FUTURA_INSTANCIA, opcionesPorPerfil, parseSubmission, resolverMasterclass } from '../jotform'

const mc = [
  { id: 'a', titulo: 'Armonización glútea', slug: 'armonizacion-glutea', fecha_hora: '2026-12-15T22:00:00Z', publico: ['medicina', 'odontologia'] },
  { id: 'b', titulo: 'NEXT Dentistry | Odontología', slug: 'next-dentistry', fecha_hora: '2026-12-20T22:00:00Z', publico: ['odontologia', 'pregrado'] },
  { id: 'c', titulo: 'Ciclo LEVEL UP', slug: 'level-up', fecha_hora: '2026-12-22T22:00:00Z', publico: ['otras'] },
]

describe('listas por perfil (§17)', () => {
  it('cada perfil ve solo sus masterclass + la opción fija', () => {
    expect(opcionesPorPerfil('medicina', mc)).toEqual(['Armonización glútea · 15-12-2026', FUTURA_INSTANCIA])
    expect(opcionesPorPerfil('pregrado', mc)).toEqual(['NEXT Dentistry / Odontología · 20-12-2026', FUTURA_INSTANCIA])
    expect(opcionesPorPerfil('kinesiologia', mc)).toEqual([FUTURA_INSTANCIA])
  })
  it('odontología ve las dos suyas ordenadas por fecha', () => {
    expect(opcionesPorPerfil('odontologia', mc)).toHaveLength(3)
  })
  it('agrega la hora cuando dos masterclass coinciden en título y día', () => {
    const dup = [
      { id: '1', titulo: 'Igual', fecha_hora: '2026-12-15T22:00:00Z' },
      { id: '2', titulo: 'Igual', fecha_hora: '2026-12-15T23:30:00Z' },
    ]
    const e = etiquetasMasterclass(dup)
    expect(e.get('1')).not.toBe(e.get('2'))
  })
})

describe('parseSubmission', () => {
  const answers = {
    // Títulos de sección del formulario real: no deben confundirse con las preguntas
    '2': { name: 'q2_head0', text: 'Datos personales y residencia', type: 'control_head' },
    '9': { name: 'q9_head7', text: 'Situación profesional y autorización', type: 'control_head' },
    '3': { name: 'q3_fullname1', text: 'Indícanos tu nombre y apellidos', type: 'control_fullname', answer: { first: 'María', last: 'González' }, prettyFormat: 'María González' },
    '4': { name: 'q4_email2', text: 'Indícanos tu correo electrónico', type: 'control_email', answer: 'Maria@Ejemplo.cl' },
    '5': { name: 'q5_phone3', text: 'Indícanos tu número de telefono', type: 'control_phone', answer: { full: '+56 9 1111 2222' } },
    '6': { name: 'q6_radio4', text: '¿Dónde resides?', type: 'control_radio', answer: 'Chile' },
    '7': { name: 'q7_dropdown5', text: '¿En qué región resides?', type: 'control_dropdown', answer: 'Metropolitana de Santiago' },
    '8': { name: 'q8_textbox6', text: '¿En que ciudad resides?', type: 'control_textbox', answer: 'Santiago' },
    '10': { name: 'q10_dropdown8', text: '¿Cuál es tu situación profesional actual?', type: 'control_dropdown', answer: 'Profesional titulado en Medicina' },
    '23': { name: 'masterclass_medicina', text: '¿Cuál es la masterclass de tu interés? (Medicina)', type: 'control_dropdown', answer: 'Armonización glútea · 15-12-2026' },
    '24': { name: 'masterclass_enfermeria', text: '¿Cuál es la masterclass de tu interés? (Enfermería)', type: 'control_dropdown', answer: '' },
    '14': { name: 'masterclass_slug', text: 'masterclass_slug', type: 'control_textbox', answer: 'armonizacion-glutea' },
    '16': { name: 'utm_source', text: 'utm_source', type: 'control_textbox', answer: 'meta' },
  }
  const e = parseSubmission(answers)
  it('extrae los datos principales', () => {
    expect(e.nombre).toBe('María González')
    expect(e.email).toBe('maria@ejemplo.cl')
    expect(e.whatsapp).toBe('+56 9 1111 2222')
    expect(e.perfil).toBe('medicina')
    expect(e.region).toBe('Metropolitana de Santiago')
    expect(e.utm.utm_source).toBe('meta')
  })
  it('toma la lista del perfil e ignora las vacías', () => {
    expect(e.masterclassEtiqueta).toBe('Armonización glútea · 15-12-2026')
  })
  it('guarda todas las respuestas', () => {
    expect(e.respuestas['¿Dónde resides?']).toBe('Chile')
  })
  it('resuelve la masterclass por slug oculto y, si falta, por etiqueta', () => {
    expect(resolverMasterclass(e, mc)).toEqual({ id: 'a', motivo: 'slug' })
    expect(resolverMasterclass({ ...e, masterclassSlug: '' }, mc)).toEqual({ id: 'a', motivo: 'etiqueta' })
  })
  it('"avisarme en el futuro" no asigna masterclass', () => {
    expect(resolverMasterclass({ masterclassId: '', masterclassSlug: '', masterclassEtiqueta: FUTURA_INSTANCIA }, mc)).toEqual({ id: null, motivo: 'futura' })
  })
  it('el id oculto tiene prioridad', () => {
    expect(resolverMasterclass({ masterclassId: 'c', masterclassSlug: 'level-up', masterclassEtiqueta: '' }, mc).motivo).toBe('id')
  })
})
