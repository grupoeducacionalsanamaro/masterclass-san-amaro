// Reglas de negocio puras (sin I/O) — cubiertas por pruebas unitarias.

export const MAX_SALA_ZOOM = 100

export function cuposDisponibles(cupos: number, ocupados: number): number {
  return Math.max(cupos - ocupados, 0)
}

export function estaAgotada(cupos: number, ocupados: number): boolean {
  return ocupados >= cupos
}

export interface Franja {
  id?: string
  fecha_hora: string | Date
  duracion_min: number
}

export function finDe(f: Franja): number {
  return new Date(f.fecha_hora).getTime() + f.duracion_min * 60_000
}

/** Dos franjas se cruzan si una empieza antes de que la otra termine */
export function seCruzan(a: Franja, b: Franja): boolean {
  const aIni = new Date(a.fecha_hora).getTime()
  const bIni = new Date(b.fecha_hora).getTime()
  return aIni < finDe(b) && bIni < finDe(a)
}

/** Franjas existentes que chocan con la candidata (la sala de Zoom es única) */
export function cruces<T extends Franja>(candidata: Franja, otras: T[]): T[] {
  return otras.filter((o) => o.id !== candidata.id && seCruzan(candidata, o))
}

const ZOOM_RE = /^https:\/\/([a-z0-9-]+\.)*(zoom\.us|zoomgov\.com)\/[^\s]+$/i

export function esUrlZoom(url: string): boolean {
  return ZOOM_RE.test(url.trim())
}

export interface AutomatizacionDecision {
  accion: 'enviar' | 'esperar' | 'bloquear' | 'omitir'
  motivo: string
}

/**
 * Decide qué hace el cron con una automatización (PLAN.md §9.5).
 * - Nunca envía después de iniciada la masterclass.
 * - Si requiere enlace y no está cargado: bloquea (y se alerta).
 */
export function decidirAutomatizacion(p: {
  ahora: Date
  fechaHora: Date
  minutosAntes: number
  requiereEnlace: boolean
  tieneEnlace: boolean
}): AutomatizacionDecision {
  const inicio = p.fechaHora.getTime()
  const momento = inicio - p.minutosAntes * 60_000
  if (p.ahora.getTime() >= inicio) return { accion: 'omitir', motivo: 'La masterclass ya inició' }
  if (p.ahora.getTime() < momento) return { accion: 'esperar', motivo: 'Aún no es la hora' }
  if (p.requiereEnlace && !p.tieneEnlace) return { accion: 'bloquear', motivo: 'Falta el enlace de Zoom' }
  return { accion: 'enviar', motivo: 'Es la hora' }
}
