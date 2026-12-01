import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { ocupadosPorMasterclass } from '@/lib/admin-data'
import { fechaHoraCL } from '@/lib/time'
import { Aviso, EstadoPill } from '@/components/admin/ui'
import { CompartirMasterclass } from '@/components/admin/CompartirMasterclass'
import { siteUrl } from '@/lib/env'
import { sincronizarManual } from './actions'

interface Fila {
  id: string
  titulo: string
  slug: string
  fecha_hora: string
  cupos: number
  estado: string
  instituto: { nombre: string } | { nombre: string }[] | null
  acceso: { zoom_url: string | null } | { zoom_url: string | null }[] | null
}

type SP = { instituto?: string; estado?: string; desde?: string; hasta?: string; q?: string; ok?: string; err?: string }

export default async function Lista({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  const supabase = await createClient()
  const institutosP = supabase.from('institutos').select('id, nombre').order('orden')

  let q = supabase
    .from('masterclasses')
    .select('id, titulo, slug, fecha_hora, cupos, estado, instituto:institutos(nombre), acceso:masterclass_acceso(zoom_url)')
    .order('fecha_hora', { ascending: false })
    .limit(200)
  if (sp.instituto) q = q.eq('instituto_id', sp.instituto)
  if (sp.estado) q = q.eq('estado', sp.estado)
  else q = q.neq('estado', 'archivada')
  if (sp.desde) q = q.gte('fecha_hora', new Date(`${sp.desde}T00:00:00-03:00`).toISOString())
  if (sp.hasta) q = q.lte('fecha_hora', new Date(`${sp.hasta}T23:59:59-03:00`).toISOString())
  if (sp.q) q = q.ilike('titulo', `%${sp.q.replace(/[%,]/g, ' ')}%`)
  const [{ data: institutos }, { data }] = await Promise.all([institutosP, q])
  const filas = (data ?? []) as unknown as Fila[]
  const ocupados = await ocupadosPorMasterclass(filas.map((f) => f.id))

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-navy">Masterclass</h1>
        <div className="flex gap-2">
          <form action={sincronizarManual}>
            <input type="hidden" name="volver" value="/admin/masterclasses" />
            <button className="btn btn-ghost" title="Reescribe las listas del formulario de Jotform con las masterclass publicadas">
              Sincronizar formulario
            </button>
          </form>
          <Link href="/admin/masterclasses/nueva" className="btn btn-gold">
            Nueva masterclass
          </Link>
        </div>
      </div>

      {sp.ok ? <Aviso tipo="ok">{sp.ok}</Aviso> : null}
      {sp.err ? <Aviso tipo="error">{sp.err}</Aviso> : null}

      <form className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6" method="get">
        <input name="q" defaultValue={sp.q} placeholder="Buscar por título" className="input lg:col-span-2" />
        <select name="instituto" defaultValue={sp.instituto ?? ''} className="input">
          <option value="">Todos los institutos</option>
          {(institutos ?? []).map((i) => (
            <option key={i.id} value={i.id}>
              {i.nombre}
            </option>
          ))}
        </select>
        <select name="estado" defaultValue={sp.estado ?? ''} className="input">
          <option value="">Activas (sin archivadas)</option>
          <option value="borrador">Borrador</option>
          <option value="publicada">Publicada</option>
          <option value="cerrada">Cerrada</option>
          <option value="archivada">Archivada</option>
        </select>
        <input type="date" name="desde" defaultValue={sp.desde} className="input" aria-label="Desde" />
        <input type="date" name="hasta" defaultValue={sp.hasta} className="input" aria-label="Hasta" />
        <button className="btn btn-primary sm:col-span-2 lg:col-span-6">Filtrar</button>
      </form>

      <section className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line text-left text-muted">
            <tr>
              <th className="p-3">Masterclass</th>
              <th className="p-3">Fecha (Chile)</th>
              <th className="p-3">Cupos</th>
              <th className="p-3">Zoom</th>
              <th className="p-3">Estado</th>
            </tr>
          </thead>
          <tbody>
            {filas.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-6 text-center text-muted">
                  No hay resultados.
                </td>
              </tr>
            ) : (
              filas.map((f) => {
                const a = Array.isArray(f.acceso) ? f.acceso[0] : f.acceso
                return (
                  <tr key={f.id} className="border-b border-line last:border-0">
                    <td className="p-3">
                      <Link href={`/admin/masterclasses/${f.id}`} className="font-medium text-navy hover:underline">
                        {f.titulo}
                      </Link>
                      <div className="text-xs text-muted">{(Array.isArray(f.instituto) ? f.instituto[0] : f.instituto)?.nombre}</div>
                    </td>
                    <td className="p-3">{fechaHoraCL(f.fecha_hora)}</td>
                    <td className="p-3">
                      {ocupados.get(f.id) ?? 0} / {f.cupos}
                    </td>
                    <td className="p-3">{a?.zoom_url?.trim() ? <span className="pill p-ok">Cargado</span> : <span className="pill p-warn">No cargado</span>}</td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <EstadoPill estado={f.estado} />
                        <CompartirMasterclass url={`${siteUrl()}/m/${f.slug}`} titulo={f.titulo} habilitado={f.estado === 'publicada' || f.estado === 'cerrada'} />
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </section>
    </div>
  )
}
