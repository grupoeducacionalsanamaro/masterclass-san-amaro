import { describe, expect, it } from 'vitest'
import { cruces, cuposDisponibles, decidirAutomatizacion, esUrlZoom, estaAgotada, seCruzan } from '../rules'
import { slugify, slugUnico } from '../slug'
import { etiquetaAntes, fechaCL, fromInputLocal, horaCL, momentoEnvio, toInputLocal } from '../time'
import { enlacesInvalidos, partesDeTexto, renderAsunto, renderCuerpo, requiereZoom, urlSegura, validarPlantilla, variablesDesconocidas } from '../templates'
import { perfilDesdeSituacion } from '../perfiles'
import { logoInstituto } from '../institutos-marca'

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

describe('perfiles', () => {
  it('mapea situación profesional a perfil', () => {
    expect(perfilDesdeSituacion('Profesional titulado en Medicina')).toBe('medicina')
    expect(perfilDesdeSituacion('Estudiante de pregrado')).toBe('pregrado')
    expect(perfilDesdeSituacion('Nutricionista')).toBe('otras')
  })
})

describe('logo del instituto (sigue al nombre, no al identificador)', () => {
  it('los nombres actuales del panel', () => {
    expect(logoInstituto('AGC | Instituto Superior de Odontología.')).toBe('/brand/agc.webp')
    expect(logoInstituto('HARMONY | Instituto Internacional.')).toBe('/brand/harmony.webp')
    expect(logoInstituto('SIMETRÍA | Academia de Enfermería Dermoestética.')).toBe('/brand/simetria.webp')
    expect(logoInstituto('PREMIER | Medical Institute')).toBe('/brand/premier.webp')
    expect(logoInstituto('KINEXIA | Instituto de Formación.')).toBe('/brand/kinexia.webp')
  })
  it('los nombres originales también funcionan', () => {
    expect(logoInstituto('Harmony Institute')).toBe('/brand/harmony.webp')
    expect(logoInstituto('Simetria Institute')).toBe('/brand/simetria.webp')
    expect(logoInstituto('Medical Premier Institute')).toBe('/brand/premier.webp')
    expect(logoInstituto('Circulo Society')).toBe('/brand/circulo.webp')
  })
  it('gana la marca que aparece primero y un nombre desconocido no tiene logo', () => {
    expect(logoInstituto('AGC | Academia Harmony')).toBe('/brand/agc.webp')
    expect(logoInstituto('Instituto Nuevo')).toBeNull()
    expect(logoInstituto(null)).toBeNull()
  })
})

describe('enlaces en los correos', () => {
  it('solo acepta direcciones seguras', () => {
    expect(urlSegura('https://sanamaro.cl/m/x')).toBe('https://sanamaro.cl/m/x')
    expect(urlSegura('www.sanamaro.cl')).toBe('https://www.sanamaro.cl/')
    expect(urlSegura('mailto:admision@sanamaro.cl')).toBe('mailto:admision@sanamaro.cl')
    expect(urlSegura('javascript:alert(1)')).toBeNull()
    expect(urlSegura('data:text/html,hola')).toBeNull()
    expect(urlSegura('sanamaro.cl')).toBeNull()
    expect(urlSegura('https://con espacio.cl')).toBeNull()
  })
  it('convierte [texto](url) y direcciones sueltas en enlaces', () => {
    const p = partesDeTexto('Mira [el programa](https://sanamaro.cl/p) o https://sanamaro.cl/q. Gracias')
    const enlaces = p.filter((x) => x.t === 'enlace')
    expect(enlaces.map((x) => (x as { url: string }).url)).toEqual(['https://sanamaro.cl/p', 'https://sanamaro.cl/q'])
    expect(p.map((x) => x.v).join('')).toContain('el programa')
    // el punto final de la frase no forma parte de la dirección
    const ultimoEnlace = p.map((x) => x.t).lastIndexOf('enlace')
    expect(p.slice(ultimoEnlace + 1).map((x) => x.v).join('')).toBe('. Gracias')
  })
  it('una dirección no segura queda como texto, sin enlace', () => {
    const p = partesDeTexto('[clic](javascript:alert(1))')
    expect(p.some((x) => x.t === 'enlace')).toBe(false)
  })
  it('los botones llevan su dirección y descartan las inseguras', () => {
    const ok = renderCuerpo('Hola\n\n[boton: Ver | https://sanamaro.cl]', { nombre: 'Ana' })
    expect(ok.find((b) => b.tipo === 'boton')).toMatchObject({ texto: 'Ver', url: 'https://sanamaro.cl/' })
    const mal = renderCuerpo('[boton: Ver | javascript:alert(1)]', {})
    expect(mal.some((b) => b.tipo === 'boton')).toBe(false)
  })
  it('una variable dentro del botón se completa al enviar', () => {
    const b = renderCuerpo('[boton: Cancelar | {enlace_cancelar}]', { enlace_cancelar: 'https://x.cl/cancelar/1' })
    expect(b[0]).toMatchObject({ tipo: 'boton', url: 'https://x.cl/cancelar/1' })
  })
  it('valida al guardar: detecta enlaces malos pero acepta variables', () => {
    expect(enlacesInvalidos('[boton: A | {enlace_zoom}] [x](https://ok.cl)')).toEqual([])
    expect(enlacesInvalidos('[boton: A | ftp://malo]')).toEqual(['ftp://malo'])
    expect(validarPlantilla('Asunto', '[boton: A | sin-esquema.cl]').join(' ')).toContain('Enlace no válido')
  })
  it('detecta cuando el mensaje exige el Zoom', () => {
    expect(requiereZoom('Entra aquí: {enlace_zoom}')).toBe(true)
    expect(requiereZoom('[[si_enlace]]Entra: {enlace_zoom}[[/si_enlace]]')).toBe(false)
    expect(requiereZoom('Hola {nombre}')).toBe(false)
  })
  it('la etiqueta {enlace_masterclass} es válida', () => {
    expect(variablesDesconocidas('Mira {enlace_masterclass}')).toEqual([])
  })
})
