// Importación de leads: lectura de archivos, detección de columnas y asociación a instituto / masterclass.
// Todo son funciones puras (sin acceso a la base de datos) para poder probarlas.
import { marcaDe } from './institutos-marca'
import { REGIONES } from './formulario'
import { limpiarCorreo, sugerirCorreo } from './correo'

export type Tabla = { cabecera: string[]; filas: string[][] }

export function normalizar(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[_\-.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Decodifica el archivo: UTF-16 (como exporta Meta), UTF-8 con o sin BOM, y latin1 como último recurso. */
export function decodificarTexto(buf: ArrayBuffer): string {
  const b = new Uint8Array(buf)
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b.subarray(2))
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b.subarray(2))
  const utf8 = new TextDecoder('utf-8').decode(b)
  if (!utf8.includes('�')) return utf8.replace(/^﻿/, '')
  return new TextDecoder('latin1').decode(b)
}

function detectarSeparador(texto: string): string {
  const primera = texto.split(/\r?\n/, 1)[0] ?? ''
  const cuentas = [',', ';', '\t'].map((s) => ({ s, n: primera.split(s).length - 1 }))
  cuentas.sort((a, b) => b.n - a.n)
  return cuentas[0].n > 0 ? cuentas[0].s : ','
}

/** Lector CSV con comillas, saltos de línea dentro de una celda y separador automático. */
export function parsearCsv(texto: string): Tabla {
  const sep = detectarSeparador(texto)
  const filas: string[][] = []
  let fila: string[] = []
  let celdaAct = ''
  let enComillas = false
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]
    if (enComillas) {
      if (c === '"') {
        if (texto[i + 1] === '"') {
          celdaAct += '"'
          i++
        } else enComillas = false
      } else celdaAct += c
    } else if (c === '"') enComillas = true
    else if (c === sep) {
      fila.push(celdaAct)
      celdaAct = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++
      fila.push(celdaAct)
      celdaAct = ''
      filas.push(fila)
      fila = []
    } else celdaAct += c
  }
  if (celdaAct !== '' || fila.length) {
    fila.push(celdaAct)
    filas.push(fila)
  }
  const utiles = filas.filter((f) => f.some((x) => x.trim() !== ''))
  const cabecera = (utiles.shift() ?? []).map((h) => h.trim())
  return { cabecera, filas: utiles.map((f) => cabecera.map((_, i) => (f[i] ?? '').trim())) }
}

export type Columnas = {
  nombre: number
  apellido: number
  email: number
  telefono: number
  asociacion: number
  fecha: number
  campana: number
  ciudad: number
  region: number
}

/** Adivina qué columna es cada dato a partir del nombre del encabezado (se puede corregir a mano). */
export function detectarColumnas(cabecera: string[]): Columnas {
  const h = cabecera.map(normalizar)
  const buscar = (...pats: RegExp[]) => {
    for (const p of pats) {
      const i = h.findIndex((x) => p.test(x))
      if (i >= 0) return i
    }
    return -1
  }
  return {
    email: buscar(/e ?mail|correo/),
    telefono: buscar(/phone|telefono|celular|whatsapp|movil|fono/),
    apellido: buscar(/^apellidos?$|last name|surname/),
    nombre: buscar(/^full name$|nombre completo|^nombre$|^name$|first name|^nombres?$/, /nombre|name/),
    asociacion: buscar(/profesion.*instituto|instituto.*profesion/, /instituto/, /profesion/, /especialidad|programa|masterclass|curso|interes|situacion/),
    fecha: buscar(/created time|fecha|date/),
    campana: buscar(/campaign name|nombre de la campana|^campana$|campaign/, /campa/),
    ciudad: buscar(/^city$|ciudad|comuna|city/),
    region: buscar(/^state$|^region$|regi[oó]n|provincia|^state_province/),
  }
}

export function limpiarEmail(v: string): string | null {
  const e = limpiarCorreo(v)
  return e ? (sugerirCorreo(e) ?? e) : null
}

/** ¿El correo traía un error de tipeo que se corrigió solo? */
export function correoCorregido(v: string): boolean {
  const e = limpiarCorreo(v)
  return Boolean(e && sugerirCorreo(e))
}

/** Quita prefijos de Meta («p:+569…») y espacios; conserva el + inicial. */
export function limpiarTelefono(v: string): string | null {
  let t = v.trim().replace(/^p:/i, '')
  const mas = t.startsWith('+')
  t = t.replace(/[^\d]/g, '')
  if (t.length < 7) return null
  return (mas ? '+' : '') + t
}

/** Fecha del lead: ISO, dd/mm/aaaa o fecha de Excel. Si no se entiende, devuelve null. */
export function parsearFecha(v: string | Date | null | undefined): Date | null {
  if (!v) return null
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v
  const s = v.trim()
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:[ T](\d{1,2}):(\d{2}))?/)
  if (dmy) {
    const d = new Date(Date.UTC(+dmy[3], +dmy[2] - 1, +dmy[1], +(dmy[4] ?? 12), +(dmy[5] ?? 0)))
    return isNaN(d.getTime()) ? null : d
  }
  const d = new Date(s)
  return isNaN(d.getTime()) ? null : d
}

export type Instituto = { id: string; nombre: string }
export type MasterclassOpc = { id: string; titulo: string; instituto_id: string; fecha_hora: string; estado: string }
export type Destino = { masterclassId: string | null; institutoId: string | null }

/** Instituto cuyo nombre aparece en el texto (por marca conocida o por su nombre). */
export function institutoDeTexto(texto: string, institutos: Instituto[]): Instituto | null {
  const marca = marcaDe(texto)
  if (marca) {
    const porMarca = institutos.find((i) => marcaDe(i.nombre) === marca)
    if (porMarca) return porMarca
  }
  const n = normalizar(texto)
  let mejor: { pos: number; i: Instituto } | null = null
  for (const i of institutos) {
    const clave = normalizar(i.nombre.split('|')[0]).trim()
    if (clave.length < 4) continue
    const pos = n.indexOf(clave)
    if (pos >= 0 && (!mejor || pos < mejor.pos)) mejor = { pos, i }
  }
  return mejor?.i ?? null
}

/**
 * Destino sugerido para un texto del archivo (p. ej. «Odontólogo - AGC»):
 * 1) si nombra una masterclass, esa; 2) si nombra un instituto con una sola masterclass vigente, esa;
 * 3) si nombra un instituto con varias (o ninguna), queda a nivel instituto para que el equipo elija.
 */
export function sugerirDestino(texto: string, institutos: Instituto[], masterclasses: MasterclassOpc[], ahora = new Date()): Destino {
  const n = normalizar(texto)
  if (!n) return { masterclassId: null, institutoId: null }
  const vigentes = masterclasses.filter((m) => m.estado !== 'archivada')
  const porTitulo = vigentes.find((m) => {
    const t = normalizar(m.titulo)
    return t.length >= 4 && n.includes(t)
  })
  if (porTitulo) return { masterclassId: porTitulo.id, institutoId: porTitulo.instituto_id }
  const inst = institutoDeTexto(texto, institutos)
  if (!inst) return { masterclassId: null, institutoId: null }
  const futuras = vigentes.filter((m) => m.instituto_id === inst.id && new Date(m.fecha_hora) >= ahora && m.estado !== 'cerrada')
  if (futuras.length === 1) return { masterclassId: futuras[0].id, institutoId: inst.id }
  return { masterclassId: null, institutoId: inst.id }
}

/** Valores distintos de una columna con su cantidad (para asignar destino por valor). */
export function valoresDistintos(filas: string[][], col: number): { valor: string; n: number }[] {
  const mapa = new Map<string, number>()
  for (const f of filas) {
    const v = col >= 0 ? (f[col] ?? '').trim() : ''
    mapa.set(v, (mapa.get(v) ?? 0) + 1)
  }
  return [...mapa.entries()].map(([valor, n]) => ({ valor, n })).sort((a, b) => b.n - a.n)
}

export const FUENTES = ['Meta Ads', 'Google Ads', 'TikTok', 'LinkedIn', 'WhatsApp', 'Email', 'Evento', 'Referido', 'Otra'] as const

/** Mes (aaaa-mm) en hora de Chile de una fecha. */
export function mesChile(d: Date): string {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago', year: 'numeric', month: '2-digit' }).format(d)
  return p.slice(0, 7)
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
/** «2026-12» → «dic 2026». */
export function etiquetaMes(m: string): string {
  const [a, mm] = m.split('-')
  return `${MESES[Number(mm) - 1] ?? mm} ${a}`
}

/** Lista de meses (aaaa-mm) entre dos meses, ambos incluidos. */
export function mesesEntre(desde: string, hasta: string): string[] {
  const out: string[] = []
  let [a, m] = desde.split('-').map(Number)
  const [ah, mh] = hasta.split('-').map(Number)
  while (a < ah || (a === ah && m <= mh)) {
    out.push(`${a}-${String(m).padStart(2, '0')}`)
    m++
    if (m > 12) {
      m = 1
      a++
    }
  }
  return out
}

/** Región de Chile a partir de un texto libre («RM», «Santiago», «valparaiso»…). Devuelve el nombre oficial o null. */
export function regionDeTexto(texto: string | null | undefined): string | null {
  const n = normalizar(texto ?? '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
  if (!n) return null
  if (n === 'rm' || n.includes('metropolitana') || n === 'santiago') return 'Metropolitana de Santiago'
  if (n.includes('higgins')) return REGIONES.find((r) => r.includes('Higgins')) ?? null
  for (const r of REGIONES) {
    const rn = normalizar(r).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
    if (n === rn || n.includes(rn) || (n.length >= 4 && rn.includes(n))) return r
  }
  return null
}
