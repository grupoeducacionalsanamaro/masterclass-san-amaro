import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { fechaHoraCL } from '@/lib/time'

type SP = { usuario?: string; accion?: string; desde?: string; hasta?: string; pagina?: string }
const POR_PAGINA = 50

export default async function Registro({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  const supabase = await createClient()
  const pagina = Math.max(Number(sp.pagina) || 1, 1)
  const [{ data: usuarios }, { data: acciones }] = await Promise.all([
    supabase.from('admin_users').select('id, nombre').order('nombre'),
    supabase.from('audit_log').select('accion').limit(2000),
  ])
  let q = supabase.from('audit_log').select('id, user_id, accion, entidad, entidad_id, antes, despues, created_at', { count: 'exact' }).order('created_at', { ascending: false })
  if (sp.usuario) q = q.eq('user_id', sp.usuario)
  if (sp.accion) q = q.eq('accion', sp.accion)
  if (sp.desde) q = q.gte('created_at', new Date(`${sp.desde}T00:00:00-03:00`).toISOString())
  if (sp.hasta) q = q.lte('created_at', new Date(`${sp.hasta}T23:59:59-03:00`).toISOString())
  const { data, count } = await q.range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1)
  const nombres = new Map((usuarios ?? []).map((u) => [u.id as string, u.nombre as string]))
  const tiposAccion = [...new Set((acciones ?? []).map((a) => a.accion as string))].sort()
  const paginas = Math.max(Math.ceil((count ?? 0) / POR_PAGINA), 1)
  const qs = (p: number) => { const x = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]); x.set('pagina', String(p)); return x.toString() }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-navy">Registro de cambios</h1>
      <form method="get" className="card grid gap-3 p-4 sm:grid-cols-4">
        <select name="usuario" defaultValue={sp.usuario ?? ''} className="input"><option value="">Todos los usuarios</option>{(usuarios ?? []).map((u) => (<option key={u.id} value={u.id}>{u.nombre}</option>))}</select>
        <select name="accion" defaultValue={sp.accion ?? ''} className="input"><option value="">Todas las acciones</option>{tiposAccion.map((a) => (<option key={a} value={a}>{a}</option>))}</select>
        <input type="date" name="desde" defaultValue={sp.desde} className="input" aria-label="Desde" />
        <input type="date" name="hasta" defaultValue={sp.hasta} className="input" aria-label="Hasta" />
        <button className="btn btn-primary sm:col-span-4">Filtrar</button>
      </form>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line text-left text-muted"><tr><th className="p-3">Cuándo (Chile)</th><th className="p-3">Quién</th><th className="p-3">Acción</th><th className="p-3">Entidad</th><th className="p-3">Detalle</th></tr></thead>
          <tbody>
            {(data ?? []).length === 0 ? <tr><td colSpan={5} className="p-6 text-center text-muted">Sin registros.</td></tr> : (data ?? []).map((r) => (
              <tr key={r.id} className="border-b border-line align-top last:border-0">
                <td className="p-3 whitespace-nowrap">{fechaHoraCL(r.created_at)}</td>
                <td className="p-3">{r.user_id ? nombres.get(r.user_id) ?? '—' : 'Sistema'}</td>
                <td className="p-3 font-medium">{r.accion}</td>
                <td className="p-3">{r.entidad}</td>
                <td className="p-3">
                  {r.antes || r.despues ? (
                    <details><summary className="cursor-pointer text-navy">Ver</summary>
                      <pre className="mt-1 max-w-md overflow-auto whitespace-pre-wrap rounded bg-paper p-2 text-xs">{JSON.stringify({ antes: r.antes, despues: r.despues }, null, 2)}</pre>
                    </details>
                  ) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {paginas > 1 ? (
        <nav className="flex items-center justify-center gap-3 text-sm">
          {pagina > 1 ? <Link className="btn btn-ghost" href={`/admin/registro?${qs(pagina - 1)}`}>← Anterior</Link> : null}
          <span>Página {pagina} de {paginas}</span>
          {pagina < paginas ? <Link className="btn btn-ghost" href={`/admin/registro?${qs(pagina + 1)}`}>Siguiente →</Link> : null}
        </nav>
      ) : null}
    </div>
  )
}
