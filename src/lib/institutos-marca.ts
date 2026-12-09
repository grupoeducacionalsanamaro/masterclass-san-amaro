// Logos de los institutos. El logo se elige por el NOMBRE del instituto (lo que ve la gente),
// no por su identificador interno: si renombran un instituto en el panel, el logo no puede quedar
// desfasado. Un instituto cuyo nombre no coincide con ninguno muestra un monograma.
const LOGOS: { clave: string; archivo: string }[] = [
  { clave: 'harmony', archivo: '/brand/harmony.webp' },
  { clave: 'simetr', archivo: '/brand/simetria.webp' }, // Simetria / Simetría
  { clave: 'agc', archivo: '/brand/agc.webp' },
  { clave: 'premier', archivo: '/brand/premier.webp' },
  { clave: 'kinexia', archivo: '/brand/kinexia.webp' },
  { clave: 'koncepto', archivo: '/brand/koncepto.webp' },
  { clave: 'circulo', archivo: '/brand/circulo.webp' }, // Círculo / Circulo
]

function normalizar(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/** Logo del instituto según su nombre (gana la marca que aparece primero, p. ej. «AGC | Instituto…»). */
export function logoInstituto(nombre: string | null | undefined): string | null {
  if (!nombre) return null
  const n = normalizar(nombre)
  let mejor: { pos: number; archivo: string } | null = null
  for (const l of LOGOS) {
    const pos = n.indexOf(l.clave)
    if (pos >= 0 && (!mejor || pos < mejor.pos)) mejor = { pos, archivo: l.archivo }
  }
  return mejor?.archivo ?? null
}

/** Marca (clave) que aparece primero en un texto, p. ej. «Odontólogo · AGC» → 'agc'. Sirve para asociar leads a institutos. */
export function marcaDe(texto: string | null | undefined): string | null {
  if (!texto) return null
  const n = normalizar(texto)
  let mejor: { pos: number; clave: string } | null = null
  for (const l of LOGOS) {
    const pos = n.indexOf(l.clave)
    if (pos >= 0 && (!mejor || pos < mejor.pos)) mejor = { pos, clave: l.clave }
  }
  return mejor?.clave ?? null
}

export function inicial(nombre: string): string {
  return (nombre.trim()[0] ?? '·').toUpperCase()
}
