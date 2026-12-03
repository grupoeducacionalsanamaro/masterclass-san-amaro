import { Aviso } from '@/components/admin/ui'
import { logoInstituto, inicial } from '@/lib/institutos-marca'
import { createClient } from '@/lib/supabase/server'
import { agregarInstituto, alternarInstituto, mover, renombrarInstituto } from './actions'

export default async function Institutos({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const sp = await searchParams
  const supabase = await createClient()
  const [{ data }, { data: mcs }] = await Promise.all([
    supabase.from('institutos').select('id, nombre, slug, activo, orden').order('orden'),
    supabase.from('masterclasses').select('instituto_id').neq('estado', 'archivada'),
  ])
  const filas = data ?? []
  // Cuántas masterclass (no archivadas) tiene cada instituto
  const cuenta = new Map<string, number>()
  for (const m of mcs ?? []) cuenta.set(m.instituto_id as string, (cuenta.get(m.instituto_id as string) ?? 0) + 1)
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-navy">Institutos</h1>
      <p className="text-sm text-muted">Son las etiquetas/filtros de la web. Desactivar un instituto lo oculta del filtro, pero sus masterclass no se borran.</p>
      <Aviso tipo="warn">
        <b>Renombrar cambia el nombre en todas sus masterclass.</b> Cada masterclass queda asociada a esta fila, no al nombre: si cambias «Harmony» por «AGC», las masterclass de Harmony pasarán a mostrarse como AGC. Para un instituto distinto, usa «Agregar» abajo y luego cambia el instituto en cada masterclass. El logo se elige según el nombre (Harmony, Simetría, AGC, Premier, Kinexia, Koncepto, Círculo).
      </Aviso>
      {sp.ok ? <Aviso tipo="ok">{sp.ok}</Aviso> : null}
      {sp.err ? <Aviso tipo="error">{sp.err}</Aviso> : null}
      <ul className="card divide-y divide-line">
        {filas.map((i, idx) => (
          <li key={i.id} className="flex flex-wrap items-center gap-3 p-4">
            <span className="grid size-12 flex-none place-items-center overflow-hidden rounded-full border border-line bg-white">
              {logoInstituto(i.nombre) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logoInstituto(i.nombre)!} alt="" width={48} height={48} className="size-full object-cover" />
              ) : (
                <span className="font-display text-lg text-black">{inicial(i.nombre)}</span>
              )}
            </span>
            <form action={renombrarInstituto} className="flex flex-1 gap-2">
              <input type="hidden" name="id" value={i.id} />
              <input name="nombre" defaultValue={i.nombre} className="input max-w-sm" aria-label="Nombre" />
              <button className="btn btn-ghost">Renombrar</button>
            </form>
            <span className="pill p-info">{cuenta.get(i.id) ?? 0} masterclass</span>
            <span className={`pill ${i.activo ? 'p-ok' : ''}`}>{i.activo ? 'Activo' : 'Inactivo'}</span>
            <form action={mover}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="dir" value="-1" /><button className="btn btn-ghost" disabled={idx === 0} aria-label="Subir">↑</button></form>
            <form action={mover}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="dir" value="1" /><button className="btn btn-ghost" disabled={idx === filas.length - 1} aria-label="Bajar">↓</button></form>
            <form action={alternarInstituto}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="activo" value={i.activo ? '0' : '1'} /><button className="btn btn-ghost">{i.activo ? 'Desactivar' : 'Activar'}</button></form>
          </li>
        ))}
      </ul>
      <form action={agregarInstituto} className="card flex flex-wrap items-end gap-3 p-4">
        <div className="flex-1"><label className="label" htmlFor="nuevo">Nuevo instituto</label><input id="nuevo" name="nombre" required className="input" /></div>
        <button className="btn btn-gold">Agregar</button>
      </form>
    </div>
  )
}
