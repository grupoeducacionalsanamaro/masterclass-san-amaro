import Link from 'next/link'
import { notFound } from 'next/navigation'
import { EstadoPill } from '@/components/admin/ui'
import { createClient } from '@/lib/supabase/server'
import { nombrePerfil } from '@/lib/perfiles'
import { fechaHoraCL } from '@/lib/time'

export default async function Detalle({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: i } = await supabase.from('inscripciones_admin').select('*').eq('id', id).maybeSingle()
  if (!i) notFound()
  const { data: envios } = await supabase.from('envios_correo').select('id, tipo, origen, estado, error, reenvio, enviado_en, created_at').eq('inscripcion_id', id).order('created_at', { ascending: false })
  const respuestas = Object.entries((i.respuestas ?? {}) as Record<string, string>).filter(([k]) => !k.startsWith('_'))

  return (
    <div className="space-y-5">
      <Link href="/admin/inscritos" className="text-sm text-muted hover:underline">← Inscritos</Link>
      <h1 className="text-2xl font-bold text-navy">{i.nombre}</h1>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="mb-3 font-semibold text-navy">Datos</h2>
          <dl className="grid grid-cols-[130px_1fr] gap-y-2 text-sm">
            <dt className="text-muted">Correo</dt><dd>{i.email}</dd>
            <dt className="text-muted">WhatsApp</dt><dd>{i.whatsapp ?? '—'}</dd>
            <dt className="text-muted">Perfil</dt><dd>{nombrePerfil(i.perfil)}</dd>
            <dt className="text-muted">Masterclass</dt><dd>{i.masterclass_titulo ?? '— (futura instancia)'}</dd>
            <dt className="text-muted">Estado</dt><dd><EstadoPill estado={i.estado} /></dd>
            <dt className="text-muted">Registro</dt><dd>{fechaHoraCL(i.created_at)}</dd>
            <dt className="text-muted">Origen</dt><dd>{[i.utm_source, i.utm_medium, i.utm_campaign, i.utm_content].filter(Boolean).join(' / ') || '—'}</dd>
          </dl>
        </section>
        <section className="card p-5">
          <h2 className="mb-3 font-semibold text-navy">Respuestas del formulario</h2>
          <dl className="grid grid-cols-[1fr_1fr] gap-y-2 text-sm">
            {respuestas.map(([k, v]) => (<div key={k} className="contents"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>))}
          </dl>
        </section>
      </div>
      <section className="card overflow-x-auto">
        <h2 className="p-4 font-semibold text-navy">Correos enviados</h2>
        <table className="w-full text-sm">
          <thead className="border-y border-line text-left text-muted"><tr><th className="p-3">Tipo</th><th className="p-3">Origen</th><th className="p-3">Estado</th><th className="p-3">Fecha</th></tr></thead>
          <tbody>
            {(envios ?? []).length === 0 ? <tr><td colSpan={4} className="p-4 text-center text-muted">Sin correos.</td></tr> : (envios ?? []).map((e) => (
              <tr key={e.id} className="border-b border-line last:border-0">
                <td className="p-3">{e.tipo === 'personalizado' ? 'mensaje personalizado' : e.tipo}{e.reenvio && e.tipo !== 'personalizado' ? ' (reenvío)' : ''}</td><td className="p-3">{e.origen}</td>
                <td className="p-3"><EstadoPill estado={e.estado} />{e.error ? <div className="text-xs err-ink">{e.error}</div> : null}</td>
                <td className="p-3">{fechaHoraCL(e.enviado_en ?? e.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  )
}
