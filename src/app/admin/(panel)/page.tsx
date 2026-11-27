import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { fechaHoraCL } from '@/lib/time'
import { EstadoPill } from '@/components/admin/ui'
import { ocupadosPorMasterclass } from '@/lib/admin-data'

interface Fila {
  id: string
  titulo: string
  fecha_hora: string
  cupos: number
  estado: string
  instituto: { nombre: string } | { nombre: string }[] | null
  acceso: { zoom_url: string | null } | { zoom_url: string | null }[] | null
}

export default async function Dashboard() {
  const supabase = await createClient()
  const ahora = new Date().toISOString()
  const { data } = await supabase
    .from('masterclasses')
    .select('id, titulo, fecha_hora, cupos, estado, instituto:institutos(nombre), acceso:masterclass_acceso(zoom_url)')
    .in('estado', ['publicada', 'borrador'])
    .gt('fecha_hora', ahora)
    .order('fecha_hora')
    .limit(20)
  const filas = (data ?? []) as unknown as Fila[]

  const ocupados = await ocupadosPorMasterclass(filas.map((f) => f.id))
  const { count: totalInscritos } = await supabase.from('inscripciones').select('id', { count: 'exact', head: true }).eq('estado', 'confirmada')
  const { count: interesados } = await supabase.from('inscripciones').select('id', { count: 'exact', head: true }).eq('estado', 'interesado')

  // eslint-disable-next-line react-hooks/purity -- página dinámica de servidor: se necesita la hora actual
  const en24h = Date.now() + 24 * 3600_000
  const tieneZoom = (f: Fila) => {
    const a = Array.isArray(f.acceso) ? f.acceso[0] : f.acceso
    return Boolean(a?.zoom_url?.trim())
  }
  const alertas = filas.filter((f) => f.estado === 'publicada' && !tieneZoom(f) && new Date(f.fecha_hora).getTime() < en24h)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-navy">Panel</h1>
        <Link href="/admin/masterclasses/nueva" className="btn btn-gold">
          Nueva masterclass
        </Link>
      </div>

      {alertas.length ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4">
          <p className="font-semibold text-amber-900">Atención: falta el enlace de Zoom</p>
          <ul className="mt-1 list-disc pl-5 text-sm text-amber-900">
            {alertas.map((a) => (
              <li key={a.id}>
                <Link href={`/admin/masterclasses/${a.id}?tab=zoom`} className="underline">
                  {a.titulo}
                </Link>{' '}
                empieza en menos de 24 h ({fechaHoraCL(a.fecha_hora)})
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <Kpi titulo="Próximas masterclass" valor={filas.length} />
        <Kpi titulo="Inscritos confirmados" valor={totalInscritos ?? 0} />
        <Kpi titulo="Interesados (futuras instancias)" valor={interesados ?? 0} />
      </div>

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
                  No hay masterclass próximas.
                </td>
              </tr>
            ) : (
              filas.map((f) => (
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
                  <td className="p-3">{tieneZoom(f) ? <span className="pill bg-emerald-100 text-emerald-800">Enlace cargado</span> : <span className="pill bg-amber-100 text-amber-800">Enlace no cargado</span>}</td>
                  <td className="p-3">
                    <EstadoPill estado={f.estado} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  )
}

function Kpi({ titulo, valor }: { titulo: string; valor: number }) {
  return (
    <div className="card p-4">
      <p className="text-sm text-muted">{titulo}</p>
      <p className="mt-1 text-3xl font-bold text-navy">{valor}</p>
    </div>
  )
}
