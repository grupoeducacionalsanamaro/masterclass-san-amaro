/**
 * Trae todas las filas de una consulta en tramos de 1000 (el límite de la API de Supabase).
 * `pedir(desde, hasta)` debe devolver la consulta con `.range(desde, hasta)` ya aplicado.
 */
export async function todasLasFilas<T>(
  pedir: (desde: number, hasta: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  maximo = 100_000,
): Promise<{ data: T[]; error: string | null }> {
  const TRAMO = 1000
  const out: T[] = []
  for (let desde = 0; desde < maximo; desde += TRAMO) {
    const { data, error } = await pedir(desde, desde + TRAMO - 1)
    if (error) return { data: out, error: error.message }
    out.push(...(data ?? []))
    if (!data || data.length < TRAMO) break
  }
  return { data: out, error: null }
}
