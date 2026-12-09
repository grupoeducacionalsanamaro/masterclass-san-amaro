import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { Encabezado } from '@/components/admin/ui'
import { InvitarLeads } from '@/components/admin/InvitarLeads'
import { createClient } from '@/lib/supabase/server'
import { ASUNTO_INVITACION, INTRO_INVITACION, leadsInvitables, masterclassDisponibles } from '@/lib/email/invitaciones'
import { fechaHoraCL } from '@/lib/time'

export const dynamic = 'force-dynamic'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function Invitar({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams
  const uno = (k: string) => (typeof raw[k] === 'string' ? (raw[k] as string) : undefined)
  const supabase = await createClient()
  // Todas las masterclass disponibles (para mostrar el selector) y cuáles están elegidas
  const todas = await masterclassDisponibles()
  const idsTodas = [...todas.values()].flat().map((m) => m.id)
  const enviado = uno('sel') === '1'
  const marcadas = enviado ? [raw.mc ?? []].flat().filter((x): x is string => typeof x === 'string' && UUID.test(x)) : idsTodas
  const sp = { instituto: uno('instituto'), importacion: uno('importacion'), fuente: uno('fuente'), reinvitar: uno('reinvitar') }
  const filtro = {
    instituto: sp.instituto && UUID.test(sp.instituto) ? sp.instituto : undefined,
    importacion: sp.importacion && UUID.test(sp.importacion) ? sp.importacion : undefined,
    fuente: sp.fuente?.trim() || undefined,
    reinvitar: sp.reinvitar === '1',
    masterclasses: marcadas,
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

      <form method="get" style={{ display: 'grid', gap: 18 }}>
      <input type="hidden" name="sel" value="1" />
      <section className="card" style={{ padding: 'clamp(16px,2vw,26px)', display: 'grid', gap: 12 }}>
        <h2>
          ¿A quiénes <em>invitar</em>?
        </h2>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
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
        </div>

        <ul style={{ margin: 0, paddingLeft: 22, lineHeight: 1.8 }}>
          <li>
            <b>{elegibles}</b> de {resumen.total} leads recibirían la invitación.
          </li>
          {resumen.yaInvitados > 0 ? <li>{resumen.yaInvitados} ya recibieron una invitación antes (no se repite).</li> : null}
          {resumen.yaInscritos > 0 ? <li>{resumen.yaInscritos} ya están inscritos.</li> : null}
          {resumen.deBaja > 0 ? <li>{resumen.deBaja} se dieron de baja.</li> : null}
          {resumen.sinCorreo > 0 ? <li>{resumen.sinCorreo} no tienen correo.</li> : null}
          {resumen.sinInstituto > 0 ? <li>{resumen.sinInstituto} no tienen instituto asociado.</li> : null}
          {resumen.sinMasterclass > 0 ? <li>{resumen.sinMasterclass} son de un instituto sin masterclass seleccionadas.</li> : null}
        </ul>
      </section>

      <section className="card" style={{ padding: 'clamp(16px,2vw,26px)', display: 'grid', gap: 10 }}>
        <h2>
          Masterclass que se <em>ofrecerán</em>
        </h2>
        {todas.size === 0 ? (
          <div className="vacio">
            <strong>No hay masterclass publicadas con cupos</strong>
            Publica una masterclass futura para poder invitar.
          </div>
        ) : (
          <>
            <p style={{ fontSize: 14, color: 'var(--muted)', margin: 0 }}>
              Marca las masterclass que irán en la invitación. Cada persona recibe solo las marcadas que sean de su instituto. Luego pulsa «Aplicar» para actualizar los destinatarios.
            </p>
            {[...todas.entries()].map(([instId, mcs]) => (
              <div key={instId}>
                <div style={{ fontWeight: 700, marginBottom: 4 }}>{nombreInst.get(instId) ?? 'Instituto'}</div>
                <div style={{ display: 'grid', gap: 6 }}>
                  {mcs.map((m) => (
                    <label key={m.id} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', paddingLeft: 6 }}>
                      <input type="checkbox" name="mc" value={m.id} defaultChecked={marcadas.includes(m.id)} style={{ marginTop: 5 }} />
                      <span>
                        {m.titulo} · {fechaHoraCL(m.fecha_hora)} · {m.cupos_disponibles} cupos
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
            <div>
              <button className="btn btn-primary">Aplicar selección</button>
            </div>
          </>
        )}
      </section>
      </form>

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
