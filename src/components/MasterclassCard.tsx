import Link from 'next/link'
import { ArrowRight, Clock, User } from 'lucide-react'
import { imagenUrl } from '@/lib/env'
import { inicial, logoInstituto } from '@/lib/institutos-marca'
import { diaMes, horaCL } from '@/lib/time'
import type { MasterclassPublica } from '@/lib/publico'

/* eslint-disable @next/next/no-img-element */
export function MasterclassCard({ m }: { m: MasterclassPublica }) {
  const img = imagenUrl(m.imagen_path)
  const logo = logoInstituto(m.instituto_nombre)
  const agotada = m.cupos_disponibles <= 0
  const { dia, mes } = diaMes(m.fecha_hora)
  const ocupado = Math.min(100, Math.round((m.cupos_ocupados / Math.max(m.cupos, 1)) * 100))
  const pocos = !agotada && m.cupos_disponibles <= Math.max(5, Math.round(m.cupos * 0.15))

  return (
    <Link href={`/m/${m.slug}`} className="mc-card">
      <div className="media">
        {img ? <img src={img} alt="" loading="lazy" /> : <div className="ph font-display text-[44px] text-white/25">{inicial(m.instituto_nombre)}</div>}
        <span className="badge">
          {logo ? <img src={logo} alt="" /> : <span className="grid size-[26px] place-items-center rounded-full bg-[#0d0d0d] text-[12px] font-bold text-white">{inicial(m.instituto_nombre)}</span>}
          {m.instituto_nombre}
        </span>
        <span className="date">
          <b>{dia}</b>
          <small>{mes}</small>
        </span>
      </div>
      <div className="body">
        <h3>{m.titulo}</h3>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-[color:var(--muted)]">
          {m.docente ? (
            <span className="inline-flex items-center gap-1.5">
              <User size={14} /> {m.docente}
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1.5">
            <Clock size={14} /> {horaCL(m.fecha_hora)} hrs
          </span>
        </div>
        <div className="mt-auto pt-3">
          <div className="mb-2 flex items-center justify-between text-[13px] font-semibold">
            <span style={{ color: agotada ? 'var(--bad-ink)' : pocos ? 'var(--warn-ink)' : 'var(--ok-ink)' }}>
              {agotada ? 'Cupos agotados' : pocos ? `¡Últimos ${m.cupos_disponibles} cupos!` : `${m.cupos_disponibles} cupos disponibles`}
            </span>
            <span className="go">
              {agotada ? 'Ver detalle' : 'Inscribirme'} <ArrowRight size={16} />
            </span>
          </div>
          <div className={`cupos-bar ${pocos ? 'low' : ''}`} aria-hidden="true">
            <b style={{ width: `${ocupado}%` }} />
          </div>
        </div>
      </div>
    </Link>
  )
}
