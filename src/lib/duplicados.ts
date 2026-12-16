export type FilaDuplicada = { id: string; masterclass_id: string | null; whatsapp: string | null; email: string; created_at: string }

const tel = (w: string | null) => (w ?? '').replace(/\D/g, '').slice(-9)

/**
 * Sobrantes seguros de borrar: la MISMA persona (mismo teléfono) inscrita más de una vez en la MISMA masterclass.
 * Se conserva la inscripción más antigua. Inscripciones en masterclasses distintas nunca se tocan.
 */
export function calcularSobrantes(filas: FilaDuplicada[]): string[] {
  const grupos = new Map<string, FilaDuplicada[]>()
  for (const f of filas) {
    const t = tel(f.whatsapp)
    if (!f.masterclass_id || t.length < 8) continue
    const k = `${f.masterclass_id}|${t}`
    grupos.set(k, [...(grupos.get(k) ?? []), f])
  }
  const ids: string[] = []
  for (const g of grupos.values()) {
    if (g.length < 2) continue
    g.sort((a, b) => a.created_at.localeCompare(b.created_at))
    ids.push(...g.slice(1).map((x) => x.id))
  }
  return ids
}
