import { Aviso } from '@/components/admin/ui'
import { createClient } from '@/lib/supabase/server'
import { agregarInstituto, alternarInstituto, mover, renombrarInstituto } from './actions'

export default async function Institutos({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const sp = await searchParams
  const supabase = await createClient()
  const { data } = await supabase.from('institutos').select('id, nombre, slug, activo, orden').order('orden')
  const filas = data ?? []
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-navy">Institutos</h1>
      <p className="text-sm text-muted">Son las etiquetas/filtros de la web. Desactivar un instituto lo oculta del filtro, pero sus masterclass no se borran.</p>
      {sp.ok ? <Aviso tipo="ok">{sp.ok}</Aviso> : null}
      {sp.err ? <Aviso tipo="error">{sp.err}</Aviso> : null}
      <ul className="card divide-y divide-line">
        {filas.map((i, idx) => (
          <li key={i.id} className="flex flex-wrap items-center gap-3 p-4">
            <form action={renombrarInstituto} className="flex flex-1 gap-2">
              <input type="hidden" name="id" value={i.id} />
              <input name="nombre" defaultValue={i.nombre} className="input max-w-sm" aria-label="Nombre" />
              <button className="btn btn-ghost">Renombrar</button>
            </form>
            <span className={`pill ${i.activo ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-700'}`}>{i.activo ? 'Activo' : 'Inactivo'}</span>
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
