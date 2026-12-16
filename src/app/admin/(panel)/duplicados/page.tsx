import { createClient } from '@/lib/supabase/server'
import { calcularSobrantes, type FilaDuplicada } from '@/lib/duplicados'
import { BorrarDuplicados } from '@/components/admin/BorrarDuplicados'

export const dynamic = 'force-dynamic'

export default async function Duplicados() {
  const supabase = await createClient()
  const [{ data }, { data: barridos }] = await Promise.all([
    supabase.from('inscritos_posibles_duplicados').select('id, nombre, email, whatsapp, masterclass_id, motivo, grupo, created_at').order('grupo').order('created_at'),
    supabase.from('audit_log').select('id, despues, created_at').eq('accion', 'barrido_duplicados').order('created_at', { ascending: false }).limit(10),
  ])
  const sobrantes = calcularSobrantes((data ?? []) as unknown as FilaDuplicada[])
  const fmt =(d: string) => new Date(d).toLocaleString('es-CL', { timeZone: 'America/Santiago', dateStyle: 'short', timeStyle: 'short' })
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-navy">Posibles duplicados</h1>
      <p className="text-sm text-muted">
        Cada 30 minutos el sistema elimina automáticamente de Leads los registros repetidos (mismo nombre, teléfono y correo) y los que ya están inscritos.
        Los inscritos nunca se borran solos: aquí aparecen los casos dudosos (mismo teléfono con correos distintos, por ejemplo por un error de tipeo) para que los revises.
      </p>
      <section className="card p-3">
        <BorrarDuplicados cantidad={sobrantes.length} />
      </section>
      <section className="card overflow-x-auto">
        <h2 className="p-3 font-semibold">Inscritos por revisar ({data?.length ?? 0})</h2>
        <table className="w-full text-sm">
          <thead className="border-b border-line text-left text-muted"><tr><th className="p-3">Nombre</th><th className="p-3">Correo</th><th className="p-3">WhatsApp</th><th className="p-3">Motivo</th></tr></thead>
          <tbody>
            {(data ?? []).map((r) => (
              <tr key={r.id as string} className="border-b border-line last:border-0">
                <td className="p-3 font-medium">{r.nombre as string}</td><td className="p-3">{r.email as string}</td>
                <td className="p-3">{(r.whatsapp as string) ?? '—'}</td><td className="p-3">{r.motivo as string}</td>
              </tr>
            ))}
            {(data ?? []).length === 0 && <tr><td className="p-3 text-muted" colSpan={4}>No hay casos dudosos.</td></tr>}
          </tbody>
        </table>
      </section>
      <section className="card overflow-x-auto">
        <h2 className="p-3 font-semibold">Últimos barridos que eliminaron registros</h2>
        <table className="w-full text-sm">
          <thead className="border-b border-line text-left text-muted"><tr><th className="p-3">Fecha</th><th className="p-3">Leads repetidos</th><th className="p-3">Leads ya inscritos</th></tr></thead>
          <tbody>
            {(barridos ?? []).map((b) => {
              const d = (b.despues ?? {}) as { repetidos?: number; ya_inscritos?: number }
              return (
                <tr key={b.id as string} className="border-b border-line last:border-0">
                  <td className="p-3">{fmt(b.created_at as string)}</td><td className="p-3">{d.repetidos ?? 0}</td><td className="p-3">{d.ya_inscritos ?? 0}</td>
                </tr>
              )
            })}
            {(barridos ?? []).length === 0 && <tr><td className="p-3 text-muted" colSpan={3}>Aún no se ha eliminado nada.</td></tr>}
          </tbody>
        </table>
      </section>
    </div>
  )
}
