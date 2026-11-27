export function slugify(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

/** Devuelve un slug libre agregando -2, -3… si ya existe */
export function slugUnico(base: string, existentes: Iterable<string>): string {
  const usados = new Set(existentes)
  const b = slugify(base) || 'masterclass'
  if (!usados.has(b)) return b
  let n = 2
  while (usados.has(`${b}-${n}`)) n++
  return `${b}-${n}`
}
