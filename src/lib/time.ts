import { formatInTimeZone, fromZonedTime } from 'date-fns-tz'
import { es } from 'date-fns/locale'

export const TZ = 'America/Santiago'

/** dd-MM-yyyy en hora de Chile */
export function fechaCL(d: Date | string): string {
  return formatInTimeZone(new Date(d), TZ, 'dd-MM-yyyy')
}

/** HH:mm (24 h) en hora de Chile */
export function horaCL(d: Date | string): string {
  return formatInTimeZone(new Date(d), TZ, 'HH:mm')
}

export function fechaHoraCL(d: Date | string): string {
  return `${fechaCL(d)} ${horaCL(d)}`
}

/** Valor para <input type="datetime-local"> interpretado en hora de Chile */
export function toInputLocal(d: Date | string): string {
  return formatInTimeZone(new Date(d), TZ, "yyyy-MM-dd'T'HH:mm")
}

/** Convierte el valor de un datetime-local (hora de Chile) a Date UTC */
export function fromInputLocal(v: string): Date {
  return fromZonedTime(v, TZ)
}

/** Momento en que debe salir un envío automático */
export function momentoEnvio(fechaHora: Date | string, minutosAntes: number): Date {
  return new Date(new Date(fechaHora).getTime() - minutosAntes * 60_000)
}

export function haIniciado(fechaHora: Date | string, ahora: Date = new Date()): boolean {
  return new Date(fechaHora).getTime() <= ahora.getTime()
}

export function etiquetaAntes(minutos: number): string {
  if (minutos % 1440 === 0) return `${minutos / 1440} día${minutos === 1440 ? '' : 's'}`
  if (minutos % 60 === 0) return `${minutos / 60} h`
  return `${minutos} min`
}

/** Día y mes corto en español, en hora de Chile (para las fichas de fecha). */
export function diaMes(d: Date | string): { dia: string; mes: string } {
  return {
    dia: formatInTimeZone(new Date(d), TZ, 'd'),
    mes: formatInTimeZone(new Date(d), TZ, 'MMM', { locale: es }).replace('.', ''),
  }
}

/** Fecha larga en español: «martes 15 de diciembre», en hora de Chile. */
export function fechaLarga(d: Date | string): string {
  const t = formatInTimeZone(new Date(d), TZ, "EEEE d 'de' MMMM", { locale: es })
  return t.charAt(0).toUpperCase() + t.slice(1)
}
