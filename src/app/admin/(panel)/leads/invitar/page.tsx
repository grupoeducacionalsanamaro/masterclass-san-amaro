import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { Encabezado } from '@/components/admin/ui'
import { InvitarLeads } from '@/components/admin/InvitarLeads'
import { createClient } from '@/lib/supabase/server'
import { ASUNTO_INVITACION, INTRO_INVITACION, leadsInvitables } from '@/lib/email/invitaciones'
import { fechaHoraCL } from '@/lib/time'

export const dynamic = 'force-dynamic'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function Invitar({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams
  const supabase = await createClient()
  const filtro = {
    instituto: sp.instituto && UUID.test(sp.instituto) ? sp.instituto : undefined,
    importacion: sp.importacion && UUID.test(sp.importacion) ? sp.importacion : undefined,
    fuente: sp.fuente?.trim() || undefined,
    reinvitar: sp.reinvitar === '1',
  }
  const [{ resumen, disponibles }, { data: institutos }, { data: importaciones }] = await Promise.all([
    leadsInvitables(filtro),
    supabase.from('institutos').select('id, nombre').eq('activo', true).order('orden'),
    supabase.from('lead_importaciones').select('id, archivo, created_at').order('created_at', { ascending: false }).limit(30),
  ])
  const elegibles = resumen.total - resumen.sinCorreo - resumen.deBaja - resumen.yaInscritos - resumen.yaInvitados - resumen.sinInstituto - resumen.sinMasterclass
  const nombreInst = new Map((institutos ?? []).map((i) => [i.id as string, i.nombre as string]))

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <Link href="/admin/leads" className="btn chico" style={{ justifySelf: 'start' }}>
        <ArrowLeft size={16} /> Volver a leads
      </Link>
      <Encabezado
        titulo="Invitar por"
        enfasis="correo"
        sub="Envía a tus leads una invitación a las masterclass disponibles de su instituto. Cada persona recibe solo las de su propio instituto."
      />

      <section className="card" style={{ padding: 'clamp(16px,2vw,26px)', display: 'grid', gap: 12 }}>
        <h2>
          ¿A quiénes <em>invitar</em>?
        </h2>
        <form method="get" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div>
            <label className="label" htmlFor="i-i">
              Instituto
            </label>
            <select id="i-i" name="instituto" defaultValue={filtro.instituto ?? ''} className="input">
              <option value="">Todos</option>
              {(institutos ?? []).map((i) => (
                <option key={i.id as string} value={i.id as string}>
                  {i.nombre as string}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="i-b">
              Base importada
            </label>
            <select id="i-b" name="importacion" defaultValue={filtro.importacion ?? ''} className="input">
              <option value="">Todas</option>
              {(importaciones ?? []).map((i) => (
                <option key={i.id as string} value={i.id as string}>
                  {fechaHoraCL(i.created_at as string)} · {(i.archivo as string).slice(0, 40)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="i-f">
              Fuente
            </label>
            <input id="i-f" name="fuente" defaultValue={filtro.fuente ?? ''} className="input" placeholder="Ej.: Meta Ads" />
          </div>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', paddingBottom: 10 }}>
            <input type="checkbox" name="reinvitar" value="1" defaultChecked={filtro.reinvitar} /> Incluir a quienes ya recibieron una invitación
          </label>
          <button className="btn btn-primary">Aplicar</button>
        </form>

        <ul style={{ margin: 0, paddingLeft: 22, lineHeight: 1.8 }}>
          <li>
            <b>{elegibles}</b> de {resumen.total} leads recibirían la invitación.
          </li>
          {resumen.yaInvitados > 0 ? <li>{resumen.yaInvitados} ya recibieron una invitación antes (no se repite).</li> : null}
          {resumen.yaInscritos > 0 ? <li>{resumen.yaInscritos} ya están inscritos.</li> : null}
          {resumen.deBaja > 0 ? <li>{resumen.deBaja} se dieron de baja.</li> : null}
          {resumen.sinCorreo > 0 ? <li>{resumen.sinCorreo} no tienen correo.</li> : null}
          {resumen.sinInstituto > 0 ? <li>{resumen.sinInstituto} no tienen instituto asociado.</li> : null}
          {resumen.sinMasterclass > 0 ? <li>{resumen.sinMasterclass} son de un instituto sin masterclass disponibles ahora.</li> : null}
        </ul>
      </section>

      <section className="card" style={{ padding: 'clamp(16px,2vw,26px)', display: 'grid', gap: 10 }}>
        <h2>
          Masterclass que se <em>ofrecerán</em>
        </h2>
        {disponibles.size === 0 ? (
          <div className="vacio">
            <strong>No hay masterclass publicadas con cupos</strong>
            Publica una masterclass futura para poder invitar.
          </div>
        ) : (
          [...disponibles.entries()].map(([instId, mcs]) => (
            <div key={instId}>
              <div style={{ fontWeight: 700, marginBottom: 4 }}>{nombreInst.get(instId) ?? 'Instituto'}</div>
              <ul style={{ margin: 0, paddingLeft: 22, lineHeight: 1.7 }}>
                {mcs.map((m) => (
                  <li key={m.id}>
                    {m.titulo} · {fechaHoraCL(m.fecha_hora)} · {m.cupos_disponibles} cupos
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </section>

      <InvitarLeads
        filtro={filtro}
        destinatarios={elegibles}
        asuntoInicial={ASUNTO_INVITACION}
        introInicial={INTRO_INVITACION}
        institutos={(institutos ?? []).filter((i) => disponibles.has(i.id as string)).map((i) => ({ id: i.id as string, nombre: i.nombre as string }))}
      />
    </div>
  )
}
