// Datos compartidos del formulario de inscripción (cliente y servidor).
export const REGIONES = [
  'Arica y Parinacota',
  'Tarapacá',
  'Antofagasta',
  'Atacama',
  'Coquimbo',
  'Valparaíso',
  'Metropolitana de Santiago',
  'Libertador General Bernardo O’Higgins',
  'Maule',
  'Ñuble',
  'Biobío',
  'La Araucanía',
  'Los Ríos',
  'Los Lagos',
  'Aysén del General Carlos Ibáñez del Campo',
  'Magallanes y de la Antártica Chilena',
] as const

export const FUTURA = 'futura'

export interface OpcionMasterclass {
  id: string
  titulo: string
  fecha: string // dd-MM-yyyy
  hora: string // HH:mm
  instituto: string
  cuposDisponibles: number
}

export type RespuestaInscripcion =
  | { ok: true; destino: string }
  | { ok: false; mensaje?: string; errores?: Record<string, string> }
