import Link from 'next/link'
import { AlertTriangle, CircleAlert, CircleCheck, Info } from 'lucide-react'

type Tono = '' | 'p-ok' | 'p-warn' | 'p-bad' | 'p-info' | 'p-ink'
const ESTADOS: Record<string, { label: string; tono: Tono }> = {
  borrador: { label: 'Borrador', tono: '' },
  publicada: { label: 'Publicada', tono: 'p-ok' },
  cerrada: { label: 'Cerrada', tono: 'p-warn' },
  archivada: { label: 'Archivada', tono: '' },
  confirmada: { label: 'Confirmada', tono: 'p-ok' },
  cancelada: { label: 'Cancelada', tono: 'p-bad' },
  sin_cupo: { label: 'Sin cupo', tono: 'p-warn' },
  interesado: { label: 'Interesado', tono: 'p-info' },
  pendiente: { label: 'Pendiente', tono: '' },
  ejecutada: { label: 'Ejecutada', tono: 'p-ok' },
  bloqueada_sin_enlace: { label: 'Bloqueada: falta enlace', tono: 'p-bad' },
  pausada: { label: 'Pausada', tono: 'p-warn' },
  enviado: { label: 'Enviado', tono: 'p-ok' },
  error: { label: 'Error', tono: 'p-bad' },
  omitido: { label: 'Omitido', tono: '' },
}

/** Etiqueta de estado: siempre color + texto (nunca solo color). */
export function EstadoPill({ estado }: { estado: string }) {
  const e = ESTADOS[estado] ?? { label: estado, tono: '' as Tono }
  return (
    <span className={`pill ${e.tono}`}>
      <span className="dot" />
      {e.label}
    </span>
  )
}

export function Tabs({ base, actual, items }: { base: string; actual: string; items: { id: string; label: string }[] }) {
  return (
    <nav className="tabs" aria-label="Secciones">
      {items.map((t) => (
        <Link key={t.id} href={`${base}?tab=${t.id}`} aria-current={actual === t.id ? 'page' : undefined}>
          {t.label}
        </Link>
      ))}
    </nav>
  )
}

export function Aviso({ tipo = 'info', children }: { tipo?: 'info' | 'error' | 'ok' | 'warn'; children: React.ReactNode }) {
  const Icono = { info: Info, error: CircleAlert, ok: CircleCheck, warn: AlertTriangle }[tipo]
  const cls = { info: 'info', error: 'err', ok: '', warn: 'warn' }[tipo]
  return (
    <div className={`aviso ${cls}`} role={tipo === 'error' ? 'alert' : 'status'}>
      <Icono size={20} />
      <div>{children}</div>
    </div>
  )
}

/** Encabezado de página: título con una palabra en cursiva + frase que explica para qué sirve. */
export function Encabezado({ titulo, enfasis, sub, children }: { titulo: string; enfasis?: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="top">
      <div style={{ maxWidth: 760 }}>
        <h1>
          {titulo} {enfasis ? <em>{enfasis}</em> : null}
        </h1>
        {sub ? <p className="sub">{sub}</p> : null}
      </div>
      {children ? <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>{children}</div> : null}
    </div>
  )
}
