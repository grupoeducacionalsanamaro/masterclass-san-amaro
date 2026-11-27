import { describe, expect, it } from 'vitest'
import { cruces, cuposDisponibles, decidirAutomatizacion, esUrlZoom, estaAgotada, seCruzan } from '../rules'
import { slugify, slugUnico } from '../slug'
import { etiquetaAntes, fechaCL, fromInputLocal, horaCL, momentoEnvio, toInputLocal } from '../time'
import { renderAsunto, renderCuerpo, validarPlantilla, variablesDesconocidas } from '../templates'
import { perfilDesdeSituacion } from '../perfiles'
import { copiaOcultaConfirmacion } from '../env'

describe('cupos', () => {
  it('calcula disponibles y agotada', () => {
    expect(cuposDisponibles(100, 40)).toBe(60)
    expect(cuposDisponibles(100, 120)).toBe(0)
    expect(estaAgotada(100, 100)).toBe(true)
    expect(estaAgotada(100, 99)).toBe(false)
  })
})

describe('zona horaria America/Santiago', () => {
  it('verano (UTC-3): 19:00 Chile = 22:00 UTC', () => {
    const d = fromInputLocal('2026-12-15T19:00')
    expect(d.toISOString()).toBe('2026-12-15T22:00:00.000Z')
    expect(horaCL(d)).toBe('19:00')
    expect(fechaCL(d)).toBe('15-12-2026')
  })
  it('invierno (UTC-4): 19:00 Chile = 23:00 UTC', () => {
    expect(fromInputLocal('2026-07-15T19:00').toISOString()).toBe('2026-07-15T23:00:00.000Z')
  })
  it('ida y vuelta del input local', () => {
    expect(toInputLocal(fromInputLocal('2026-12-15T19:00'))).toBe('2026-12-15T19:00')
  })
  it('respeta el cambio de horario (septiembre 2026)', () => {
    // 2026-09-06 02:00 Chile entra en horario de verano: 12:00 mantiene la hora local
    expect(horaCL(fromInputLocal('2026-09-10T12:00'))).toBe('12:00')
  })
})

describe('hora de envío', () => {
  it('resta los minutos antes del inicio', () => {
    const inicio = new Date('2026-12-15T22:00:00Z')
    expect(momentoEnvio(inicio, 1440).toISOString()).toBe('2026-12-14T22:00:00.000Z')
    expect(momentoEnvio(inicio, 60).toISOString()).toBe('2026-12-15T21:00:00.000Z')
  })
  it('etiqueta legible', () => {
    expect(etiquetaAntes(1440)).toBe('1 día')
    expect(etiquetaAntes(60)).toBe('1 h')
    expect(etiquetaAntes(45)).toBe('45 min')
  })
})

describe('cruce de horarios', () => {
  const a = { id: 'a', fecha_hora: '2026-12-15T22:00:00Z', duracion_min: 60 }
  it('detecta solapamiento', () => {
    expect(seCruzan(a, { fecha_hora: '2026-12-15T22:30:00Z', duracion_min: 60 })).toBe(true)
  })
  it('no cruza si empieza justo al terminar', () => {
    expect(seCruzan(a, { fecha_hora: '2026-12-15T23:00:00Z', duracion_min: 60 })).toBe(false)
  })
  it('ignora la propia masterclass', () => {
    expect(cruces(a, [a])).toHaveLength(0)
  })
})

describe('slug', () => {
  it('normaliza tildes y símbolos', () => {
    expect(slugify('Armonización glútea: ¿qué tratar primero?')).toBe('armonizacion-glutea-que-tratar-primero')
  })
  it('evita duplicados', () => {
    expect(slugUnico('Hola mundo', ['hola-mundo', 'hola-mundo-2'])).toBe('hola-mundo-3')
  })
})

describe('plantillas', () => {
  const vars = { nombre: 'Ana', masterclass: 'MC', fecha: '01-01-2027', hora: '19:00' }
  it('reemplaza variables en el asunto', () => {
    expect(renderAsunto('Hola {nombre} - {masterclass}', vars)).toBe('Hola Ana - MC')
  })
  it('bloque condicional con enlace', () => {
    const t = 'A\n\n[[si_enlace]]Con enlace [boton: Ir | {enlace_zoom}][[/si_enlace]][[no_enlace]]Sin enlace[[/no_enlace]]'
    const con = renderCuerpo(t, { ...vars, enlace_zoom: 'https://zoom.us/j/1' })
    expect(con.some((b) => b.tipo === 'boton' && b.url === 'https://zoom.us/j/1')).toBe(true)
    expect(JSON.stringify(con)).not.toContain('Sin enlace')
    const sin = renderCuerpo(t, vars)
    expect(JSON.stringify(sin)).toContain('Sin enlace')
    expect(sin.some((b) => b.tipo === 'boton')).toBe(false)
  })
  it('valida variables desconocidas y bloques sin cerrar', () => {
    expect(variablesDesconocidas('Hola {nombre} {foo}')).toEqual(['foo'])
    expect(validarPlantilla('x', '[[si_enlace]]abierto')).toHaveLength(1)
    expect(validarPlantilla('Asunto {nombre}', 'Cuerpo {fecha}')).toEqual([])
  })
})

describe('zoom y automatizaciones', () => {
  it('valida URLs de Zoom', () => {
    expect(esUrlZoom('https://us02web.zoom.us/j/123456789?pwd=abc')).toBe(true)
    expect(esUrlZoom('https://evil.com/zoom.us/j/1')).toBe(false)
    expect(esUrlZoom('http://zoom.us/j/1')).toBe(false)
  })
  const fechaHora = new Date('2026-12-15T22:00:00Z')
  const base = { fechaHora, minutosAntes: 60, requiereEnlace: true, tieneEnlace: true }
  it('espera antes de la hora', () => {
    expect(decidirAutomatizacion({ ...base, ahora: new Date('2026-12-15T20:00:00Z') }).accion).toBe('esperar')
  })
  it('envía a la hora con enlace', () => {
    expect(decidirAutomatizacion({ ...base, ahora: new Date('2026-12-15T21:05:00Z') }).accion).toBe('enviar')
  })
  it('bloquea sin enlace', () => {
    expect(decidirAutomatizacion({ ...base, tieneEnlace: false, ahora: new Date('2026-12-15T21:05:00Z') }).accion).toBe('bloquear')
  })
  it('nunca envía una vez iniciada', () => {
    expect(decidirAutomatizacion({ ...base, ahora: new Date('2026-12-15T22:01:00Z') }).accion).toBe('omitir')
  })
  it('un recordatorio sin enlace requerido sale igual', () => {
    expect(decidirAutomatizacion({ ...base, requiereEnlace: false, tieneEnlace: false, ahora: new Date('2026-12-15T21:05:00Z') }).accion).toBe('enviar')
  })
})

describe('copia de la confirmación a los administradores', () => {
  const antes = process.env.ADMIN_ALERT_EMAILS
  it('solo la confirmación lleva copia oculta, sin repetir al destinatario', () => {
    process.env.ADMIN_ALERT_EMAILS = 'a@x.cl, b@x.cl ,c@x.cl'
    expect(copiaOcultaConfirmacion('confirmacion', 'persona@correo.cl')).toEqual(['a@x.cl', 'b@x.cl', 'c@x.cl'])
    expect(copiaOcultaConfirmacion('confirmacion', 'B@X.cl')).toEqual(['a@x.cl', 'c@x.cl'])
    expect(copiaOcultaConfirmacion('recordatorio', 'persona@correo.cl')).toBeUndefined()
    expect(copiaOcultaConfirmacion('enlace_acceso', 'persona@correo.cl')).toBeUndefined()
    process.env.ADMIN_ALERT_EMAILS = ''
    expect(copiaOcultaConfirmacion('confirmacion', 'persona@correo.cl')).toBeUndefined()
    process.env.ADMIN_ALERT_EMAILS = antes
  })
})

describe('perfiles', () => {
  it('mapea situación profesional a perfil', () => {
    expect(perfilDesdeSituacion('Profesional titulado en Medicina')).toBe('medicina')
    expect(perfilDesdeSituacion('Estudiante de pregrado')).toBe('pregrado')
    expect(perfilDesdeSituacion('Nutricionista')).toBe('otras')
  })
})
