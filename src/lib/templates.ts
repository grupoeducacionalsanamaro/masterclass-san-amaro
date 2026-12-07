// Motor de plantillas de correo (PLAN.md §9.6).
// Variables: {nombre}. Condicionales: [[si_enlace]]…[[/si_enlace]] y [[no_enlace]]…[[/no_enlace]].
// Botón: [boton: Texto | url]. Enlace dentro del texto: [texto](url) o una dirección https:// suelta.
// Párrafos separados por una línea en blanco.

export const VARIABLES = [
  'nombre',
  'masterclass',
  'instituto',
  'docente',
  'fecha',
  'hora',
  'enlace_zoom',
  'enlace_cancelar',
  'enlace_masterclass',
] as const

export type Variable = (typeof VARIABLES)[number]
export type Vars = Partial<Record<Variable, string>>

export type Parte = { t: 'texto'; v: string } | { t: 'enlace'; v: string; url: string }

export type Bloque =
  | { tipo: 'parrafo'; texto: string; partes: Parte[] }
  | { tipo: 'boton'; texto: string; url: string }

/* ---------- Etiquetas que el panel ofrece para insertar en el cuerpo ---------- */

export interface Etiqueta {
  id: string
  grupo: 'informacion' | 'boton' | 'enlace' | 'bloque'
  nombre: string
  ayuda: string
  /** Texto que se inserta en el cursor. */
  insertar: string
  /** Si es `envolver`, el texto seleccionado queda entre `antes` y `despues`. */
  envolver?: { antes: string; despues: string }
  /** El panel pide datos antes de insertar (texto del botón/enlace y su dirección). */
  pide?: 'boton' | 'enlace'
}

export const ETIQUETAS: Etiqueta[] = [
  { id: 'nombre', grupo: 'informacion', nombre: 'Nombre del participante', ayuda: 'Ej.: María González', insertar: '{nombre}' },
  { id: 'masterclass', grupo: 'informacion', nombre: 'Título de la masterclass', ayuda: 'El nombre de la actividad', insertar: '{masterclass}' },
  { id: 'instituto', grupo: 'informacion', nombre: 'Instituto', ayuda: 'Ej.: AGC | Instituto Superior', insertar: '{instituto}' },
  { id: 'docente', grupo: 'informacion', nombre: 'Docente', ayuda: 'Quien dicta la masterclass', insertar: '{docente}' },
  { id: 'fecha', grupo: 'informacion', nombre: 'Fecha', ayuda: 'Ej.: 18-12-2026', insertar: '{fecha}' },
  { id: 'hora', grupo: 'informacion', nombre: 'Hora (hora de Chile)', ayuda: 'Ej.: 20:30', insertar: '{hora}' },
  { id: 'enlace_zoom', grupo: 'informacion', nombre: 'Enlace de Zoom', ayuda: 'Solo funciona si ya está cargado', insertar: '{enlace_zoom}' },
  { id: 'enlace_cancelar', grupo: 'informacion', nombre: 'Enlace para cancelar el cupo', ayuda: 'Único para cada persona', insertar: '{enlace_cancelar}' },
  { id: 'enlace_masterclass', grupo: 'informacion', nombre: 'Enlace a la página de la masterclass', ayuda: 'La página pública', insertar: '{enlace_masterclass}' },

  { id: 'btn_zoom', grupo: 'boton', nombre: 'Botón: Ingresar a la masterclass', ayuda: 'Lleva al enlace de Zoom', insertar: '[boton: Ingresar a la masterclass | {enlace_zoom}]' },
  { id: 'btn_cancelar', grupo: 'boton', nombre: 'Botón: Cancelar mi cupo', ayuda: 'Lleva al enlace de cancelación', insertar: '[boton: Cancelar mi cupo | {enlace_cancelar}]' },
  { id: 'btn_pagina', grupo: 'boton', nombre: 'Botón: Ver la masterclass', ayuda: 'Lleva a la página pública', insertar: '[boton: Ver la masterclass | {enlace_masterclass}]' },
  { id: 'btn_propio', grupo: 'boton', nombre: 'Botón con mi propio enlace…', ayuda: 'Tú eliges el texto y la dirección', insertar: '', pide: 'boton' },

  { id: 'enlace_propio', grupo: 'enlace', nombre: 'Enlace dentro del texto…', ayuda: 'Una palabra o frase que lleva a una dirección', insertar: '', pide: 'enlace' },

  { id: 'si_enlace', grupo: 'bloque', nombre: 'Solo si el Zoom ya está cargado', ayuda: 'Rodea el texto seleccionado', insertar: '[[si_enlace]][[/si_enlace]]', envolver: { antes: '[[si_enlace]]', despues: '[[/si_enlace]]' } },
  { id: 'no_enlace', grupo: 'bloque', nombre: 'Solo si el Zoom aún NO está cargado', ayuda: 'Rodea el texto seleccionado', insertar: '[[no_enlace]][[/no_enlace]]', envolver: { antes: '[[no_enlace]]', despues: '[[/no_enlace]]' } },
]

/* ---------- Direcciones (enlaces) ---------- */

/**
 * Devuelve la dirección normalizada si es segura (https, http, mailto o tel); si no, null.
 * Una dirección que empieza con «www.» se completa con https://. Nunca se aceptan esquemas como javascript:.
 */
export function urlSegura(raw: string): string | null {
  const t = raw.trim()
  if (!t || /\s/.test(t)) return null
  const conEsquema = /^www\./i.test(t) ? `https://${t}` : t
  if (!/^(https?:\/\/|mailto:|tel:)/i.test(conEsquema)) return null
  try {
    return new URL(conEsquema).href
  } catch {
    return null
  }
}


/** Parte un texto en trozos de texto y enlaces: «[texto](url)» y direcciones https:// sueltas. */
export function partesDeTexto(texto: string): Parte[] {
  const partes: Parte[] = []
  const re = /\[([^\]\n]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s<>]+)/g
  let ultimo = 0
  let m: RegExpExecArray | null
  const empujar = (v: string) => {
    if (v) partes.push({ t: 'texto', v })
  }
  while ((m = re.exec(texto)) !== null) {
    empujar(texto.slice(ultimo, m.index))
    ultimo = m.index + m[0].length
    if (m[1] !== undefined) {
      const url = urlSegura(m[2])
      if (url) partes.push({ t: 'enlace', v: m[1], url })
      else empujar(m[0]) // dirección no segura: se deja como texto, sin enlace
    } else {
      // Dirección suelta: el punto, la coma o el paréntesis final suelen ser parte de la frase, no de la dirección
      const cruda = m[3]
      const limpia = cruda.replace(/[.,;:!?)'"]+$/, '')
      const url = urlSegura(limpia)
      if (url) {
        partes.push({ t: 'enlace', v: limpia, url })
        empujar(cruda.slice(limpia.length))
      } else empujar(cruda)
    }
  }
  empujar(texto.slice(ultimo))
  return partes
}

/* ---------- Validación ---------- */

/** Variables usadas que no existen (para validar al guardar) */
export function variablesDesconocidas(texto: string): string[] {
  const usadas = [...texto.matchAll(/\{([a-z_]+)\}/g)].map((m) => m[1])
  return [...new Set(usadas.filter((v) => !(VARIABLES as readonly string[]).includes(v)))]
}

/** Valida que los bloques condicionales estén bien cerrados */
export function condicionalesValidos(texto: string): boolean {
  for (const tag of ['si_enlace', 'no_enlace']) {
    const abre = (texto.match(new RegExp(`\\[\\[${tag}\\]\\]`, 'g')) ?? []).length
    const cierra = (texto.match(new RegExp(`\\[\\[/${tag}\\]\\]`, 'g')) ?? []).length
    if (abre !== cierra) return false
  }
  return true
}

/** ¿El texto usa {enlace_zoom} fuera de los bloques condicionales? (entonces exige que el Zoom esté cargado) */
export function requiereZoom(texto: string): boolean {
  const sinBloques = texto.replace(/\[\[si_enlace\]\][\s\S]*?\[\[\/si_enlace\]\]/g, '').replace(/\[\[no_enlace\]\][\s\S]*?\[\[\/no_enlace\]\]/g, '')
  return /\{enlace_zoom\}/.test(sinBloques)
}

/** Direcciones de botones y enlaces del cuerpo que no son válidas (tal como las escribió la persona). */
export function enlacesInvalidos(cuerpo: string): string[] {
  const malos: string[] = []
  const revisar = (crudo: string) => {
    const url = crudo.trim()
    if (/^\{[a-z_]+\}$/.test(url)) return // una variable: se resuelve al enviar
    const conVars = reemplazarVariables(url, VARIABLES_EJEMPLO)
    if (!urlSegura(conVars)) malos.push(url || '(vacío)')
  }
  for (const m of cuerpo.matchAll(/\[boton:\s*[^|\]]*\|\s*([^\]]*)\]/g)) revisar(m[1])
  for (const m of cuerpo.matchAll(/\[[^\]\n]+\]\(([^)\s]*)\)/g)) revisar(m[1])
  return [...new Set(malos)]
}

export function validarPlantilla(asunto: string, cuerpo: string): string[] {
  const errores: string[] = []
  if (!asunto.trim()) errores.push('El asunto no puede estar vacío.')
  if (!cuerpo.trim()) errores.push('El cuerpo no puede estar vacío.')
  const desconocidas = variablesDesconocidas(`${asunto}\n${cuerpo}`)
  if (desconocidas.length) errores.push(`Etiquetas no válidas: ${desconocidas.map((v) => `{${v}}`).join(', ')}`)
  if (!condicionalesValidos(cuerpo)) errores.push('Hay un bloque [[si_enlace]] o [[no_enlace]] sin cerrar.')
  const malos = enlacesInvalidos(cuerpo)
  if (malos.length) errores.push(`Enlace no válido: ${malos.map((u) => `«${u}»`).join(', ')}. Debe comenzar con https://, mailto: o tel:.`)
  return errores
}

/* ---------- Renderizado ---------- */

export function reemplazarVariables(texto: string, vars: Vars): string {
  return texto.replace(/\{([a-z_]+)\}/g, (m, k: string) => {
    const v = (vars as Record<string, string | undefined>)[k]
    return v === undefined ? m : v
  })
}

function aplicarCondicionales(texto: string, hayEnlace: boolean): string {
  let t = texto
  t = t.replace(/\[\[si_enlace\]\]([\s\S]*?)\[\[\/si_enlace\]\]/g, (_m, c: string) => (hayEnlace ? c : ''))
  t = t.replace(/\[\[no_enlace\]\]([\s\S]*?)\[\[\/no_enlace\]\]/g, (_m, c: string) => (hayEnlace ? '' : c))
  return t
}

export function renderAsunto(asunto: string, vars: Vars): string {
  return reemplazarVariables(asunto, vars).replace(/\s+/g, ' ').trim()
}

/** Convierte el cuerpo en bloques listos para renderizar en el correo */
export function renderCuerpo(cuerpo: string, vars: Vars): Bloque[] {
  const conBloques = aplicarCondicionales(cuerpo, Boolean(vars.enlace_zoom))
  const conVars = reemplazarVariables(conBloques, vars)
  const bloques: Bloque[] = []
  const parrafo = (texto: string) => {
    const t = texto.trim()
    if (t) bloques.push({ tipo: 'parrafo', texto: t, partes: partesDeTexto(t) })
  }
  for (const parte of conVars.split(/\n\s*\n/)) {
    const limpia = parte.trim()
    if (!limpia) continue
    // Un párrafo puede mezclar texto y botones: se separan en orden.
    const re = /\[boton:\s*([^|\]]+?)\s*\|\s*([^\]]*?)\s*\]/g
    let ultimo = 0
    let m: RegExpExecArray | null
    while ((m = re.exec(limpia)) !== null) {
      parrafo(limpia.slice(ultimo, m.index))
      const url = urlSegura(m[2])
      if (url) bloques.push({ tipo: 'boton', texto: m[1], url })
      ultimo = m.index + m[0].length
    }
    parrafo(limpia.slice(ultimo))
  }
  return bloques
}

export const VARIABLES_EJEMPLO: Required<Vars> = {
  nombre: 'María González',
  masterclass: 'Armonización glútea: ¿qué tratar primero?',
  instituto: 'Medical Premier Institute',
  docente: 'Dra. Ejemplo Apellido',
  fecha: '15-12-2026',
  hora: '19:00',
  enlace_zoom: 'https://zoom.us/j/0000000000',
  enlace_cancelar: 'https://ejemplo.sanamaro.cl/cancelar/00000000-0000-0000-0000-000000000000',
  enlace_masterclass: 'https://ejemplo.sanamaro.cl/m/armonizacion-glutea',
}

