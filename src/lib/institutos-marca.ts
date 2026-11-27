// Logos de los institutos (tomados de sanamaro.cl). Los que no tienen logo muestran un monograma.
export const LOGO_INSTITUTO: Record<string, string> = {
  'harmony-institute': '/brand/harmony.webp',
  'agc-institute': '/brand/agc.webp',
  'simetria-institute': '/brand/simetria.webp',
  'medical-premier-institute': '/brand/premier.webp',
  'circulo-society': '/brand/circulo.webp',
}

export function logoInstituto(slug: string | null | undefined): string | null {
  return slug ? (LOGO_INSTITUTO[slug] ?? null) : null
}

export function inicial(nombre: string): string {
  return (nombre.trim()[0] ?? '·').toUpperCase()
}
