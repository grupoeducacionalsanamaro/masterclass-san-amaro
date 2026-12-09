'use client'

import { useState } from 'react'
import { CircleCheck, Send } from 'lucide-react'
import { enviarLoteInvitacion, enviarPruebaInvitacion, prepararInvitacion } from '@/app/admin/(panel)/leads/invitar/actions'

interface Filtro {
  instituto?: string
  importacion?: string
  fuente?: string
  reinvitar?: boolean
  masterclasses?: string[]
}

export function InvitarLeads({
  filtro,
  destinatarios,
  asuntoInicial,
  introInicial,
  institutos,
}: {
  filtro: Filtro
  destinatarios: number
  asuntoInicial: string
  introInicial: string
  institutos: { id: string; nombre: string }[]
}) {
  const [asunto, setAsunto] = useState(asuntoInicial)
  const [intro, setIntro] = useState(introInicial)
  const [pruebaA, setPruebaA] = useState('')
  const [pruebaInst, setPruebaInst] = useState(institutos[0]?.id ?? '')
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)
  const [confirmo, setConfirmo] = useState(false)
  const [progreso, setProgreso] = useState<{ hecho: number; total: number } | null>(null)
  const [final, setFinal] = useState<{ enviados: number; errores: number; omitidos: number } | null>(null)
  const [ocupado, setOcupado] = useState(false)

  async function prueba() {
    setAviso(null)
    setOcupado(true)
    const r = await enviarPruebaInvitacion({ destino: pruebaA, instituto: pruebaInst, asunto, intro, masterclasses: filtro.masterclasses })
    setOcupado(false)
    setAviso(r.ok ? { tipo: 'ok', texto: `Prueba enviada a ${pruebaA}. Revisa tu bandeja (y spam).` } : { tipo: 'error', texto: r.error ?? 'No se pudo enviar la prueba' })
  }

  async function enviar() {
    setAviso(null)
    setOcupado(true)
    const p = await prepararInvitacion(filtro)
    if (!p.ok) {
      setOcupado(false)
      setAviso({ tipo: 'error', texto: p.error })
      return
    }
    const acum = { enviados: 0, errores: 0, omitidos: 0 }
    setProgreso({ hecho: 0, total: p.ids.length })
    for (let n = 0; n < p.ids.length; n += p.lote) {
      const r = await enviarLoteInvitacion({ ids: p.ids.slice(n, n + p.lote), filtro, asunto, intro })
      if (r.detalle) {
        setAviso({ tipo: 'error', texto: r.detalle })
        break
      }
      acum.enviados += r.enviados
      acum.errores += r.errores
      acum.omitidos += r.omitidos
      setProgreso({ hecho: Math.min(n + p.lote, p.ids.length), total: p.ids.length })
    }
    setProgreso(null)
    setOcupado(false)
    setConfirmo(false)
    setFinal(acum)
  }

  if (final) {
    return (
      <section className="card" style={{ padding: 'clamp(18px,2.4vw,30px)', display: 'grid', gap: 12 }}>
        <p style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 700, fontSize: 18 }}>
          <CircleCheck size={22} /> Invitaciones procesadas
        </p>
        <ul style={{ margin: 0, paddingLeft: 22, lineHeight: 1.8 }}>
          <li>
            <b>{final.enviados}</b> correos enviados.
          </li>
          {final.omitidos > 0 ? <li>{final.omitidos} omitidos (ya invitados, de baja o sin masterclass disponible).</li> : null}
          {final.errores > 0 ? <li>{final.errores} con error: quedan sin marcar, puedes volver a intentarlo.</li> : null}
        </ul>
        {aviso?.tipo === 'error' ? <p style={{ color: 'var(--bad-ink)' }}>{aviso.texto}</p> : null}
      </section>
    )
  }

  return (
    <section className="card" style={{ padding: 'clamp(16px,2vw,26px)', display: 'grid', gap: 14 }}>
      <h2>
        El <em>mensaje</em>
      </h2>
      <div>
        <label className="label" htmlFor="inv-a">
          Asunto
        </label>
        <input id="inv-a" className="input" value={asunto} onChange={(e) => setAsunto(e.target.value)} maxLength={200} />
      </div>
      <div>
        <label className="label" htmlFor="inv-t">
          Texto de bienvenida
        </label>
        <textarea id="inv-t" className="input" rows={6} value={intro} onChange={(e) => setIntro(e.target.value)} maxLength={3000} />
        <p style={{ fontSize: 13.5, color: 'var(--muted)', marginTop: 6 }}>
          Puedes usar <code>{'{nombre}'}</code> (primer nombre) e <code>{'{instituto}'}</code>. Debajo se agregan solas las masterclass disponibles del instituto de cada persona, cada una con su botón para
          inscribirse, y al final el enlace para darse de baja.
        </p>
      </div>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end', paddingTop: 4 }}>
        <div>
          <label className="label" htmlFor="inv-p">
            Enviarme una prueba a
          </label>
          <input id="inv-p" type="email" className="input" placeholder="tu@correo.cl" value={pruebaA} onChange={(e) => setPruebaA(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="inv-pi">
            Con las masterclass de
          </label>
          <select id="inv-pi" className="input" value={pruebaInst} onChange={(e) => setPruebaInst(e.target.value)}>
            {institutos.map((i) => (
              <option key={i.id} value={i.id}>
                {i.nombre}
              </option>
            ))}
          </select>
        </div>
        <button type="button" className="btn" disabled={ocupado || !pruebaA || !pruebaInst} onClick={prueba}>
          Enviar prueba
        </button>
      </div>

      {aviso ? <p style={{ color: aviso.tipo === 'ok' ? 'var(--ok-ink)' : 'var(--bad-ink)', fontWeight: 600 }}>{aviso.texto}</p> : null}

      <hr style={{ border: 0, borderTop: '1px solid var(--line)', margin: '4px 0' }} />
      <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
        <input type="checkbox" checked={confirmo} onChange={(e) => setConfirmo(e.target.checked)} style={{ marginTop: 4 }} />
        <span>
          Ya revisé el mensaje con una prueba y confirmo que quiero enviar esta invitación a <b>{destinatarios}</b> personas. No se puede deshacer.
        </span>
      </label>
      {progreso ? (
        <p>
          Enviando… {progreso.hecho} de {progreso.total}
        </p>
      ) : null}
      <div>
        <button type="button" className="btn btn-primary" disabled={ocupado || !confirmo || destinatarios === 0} onClick={enviar}>
          <Send size={16} /> Enviar a {destinatarios} personas
        </button>
      </div>
    </section>
  )
}
