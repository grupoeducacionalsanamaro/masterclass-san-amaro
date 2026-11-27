// Motor de plantillas de correo (PLAN.md §9.6).
// Variables: {nombre}. Condicionales: [[si_enlace]]…[[/si_enlace]] y [[no_enlace]]…[[/no_enlace]].
// Botón: [boton: Texto | url]. Párrafos separados por línea en blanco.

export const VARIABLES = [
  'nombre',
  'masterclass',
  'instituto',
  'docente',
  'fecha',
  'hora',
  'enlace_zoom',
  'enlace_cancelar',
] as const

export type Variable = (typeof VARIABLES)[number]
export type Vars = Partial<Record<Variable, string>>

export type Bloque =
  | { tipo: 'parrafo'; texto: string }
  | { tipo: 'boton'; texto: string; url: string }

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

export function validarPlantilla(asunto: string, cuerpo: string): string[] {
  const errores: string[] = []
  if (!asunto.trim()) errores.push('El asunto no puede estar vacío.')
  if (!cuerpo.trim()) errores.push('El cuerpo no puede estar vacío.')
  const desconocidas = variablesDesconocidas(`${asunto}\n${cuerpo}`)
  if (desconocidas.length) errores.push(`Variables no válidas: ${desconocidas.map((v) => `{${v}}`).join(', ')}`)
  if (!condicionalesValidos(cuerpo)) errores.push('Hay un bloque [[si_enlace]] o [[no_enlace]] sin cerrar.')
  return errores
}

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
  for (const parte of conVars.split(/\n\s*\n/)) {
    const limpia = parte.trim()
    if (!limpia) continue
    // Un párrafo puede mezclar texto y botones: se separan en orden.
    let resto = limpia
    const re = /\[boton:\s*([^|\]]+?)\s*\|\s*([^\]]*?)\s*\]/g
    let ultimo = 0
    let m: RegExpExecArray | null
    while ((m = re.exec(resto)) !== null) {
      const antes = resto.slice(ultimo, m.index).trim()
      if (antes) bloques.push({ tipo: 'parrafo', texto: antes })
      if (m[2]) bloques.push({ tipo: 'boton', texto: m[1], url: m[2] })
      ultimo = m.index + m[0].length
    }
    const despues = resto.slice(ultimo).trim()
    if (despues) bloques.push({ tipo: 'parrafo', texto: despues })
    resto = ''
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
}
