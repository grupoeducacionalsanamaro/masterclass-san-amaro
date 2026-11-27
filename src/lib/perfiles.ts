// Perfiles del público objetivo (PLAN.md §17). Cada uno tiene su lista en el formulario de Jotform.
export const PERFILES = [
  { id: 'pregrado', nombre: 'Estudiantes de pregrado', situacion: 'Estudiante de pregrado' },
  { id: 'odontologia', nombre: 'Odontología', situacion: 'Profesional titulado en Odontología' },
  { id: 'medicina', nombre: 'Medicina', situacion: 'Profesional titulado en Medicina' },
  { id: 'enfermeria', nombre: 'Enfermería Universitaria', situacion: 'Profesional titulado en Enfermería Universitaria' },
  { id: 'kinesiologia', nombre: 'Kinesiología', situacion: 'Profesional titulado en Kinesiología' },
  { id: 'otras', nombre: 'Otras carreras de la salud', situacion: 'Otro' },
] as const

export type PerfilId = (typeof PERFILES)[number]['id']
export const PERFIL_IDS = PERFILES.map((p) => p.id) as [PerfilId, ...PerfilId[]]

export function perfilDesdeSituacion(situacion: string | null | undefined): PerfilId {
  const s = (situacion ?? '').trim().toLowerCase()
  const found = PERFILES.find((p) => p.situacion.toLowerCase() === s)
  return found ? found.id : 'otras'
}

export function nombrePerfil(id: string | null | undefined): string {
  return PERFILES.find((p) => p.id === id)?.nombre ?? '—'
}
