import Link from 'next/link'

const ESTADOS: Record<string, { label: string; cls: string }> = {
  borrador: { label: 'Borrador', cls: 'bg-gray-100 text-gray-700' },
  publicada: { label: 'Publicada', cls: 'bg-emerald-100 text-emerald-800' },
  cerrada: { label: 'Cerrada', cls: 'bg-amber-100 text-amber-800' },
  archivada: { label: 'Archivada', cls: 'bg-slate-200 text-slate-700' },
  confirmada: { label: 'Confirmada', cls: 'bg-emerald-100 text-emerald-800' },
  cancelada: { label: 'Cancelada', cls: 'bg-red-100 text-red-800' },
  sin_cupo: { label: 'Sin cupo', cls: 'bg-orange-100 text-orange-800' },
  interesado: { label: 'Interesado', cls: 'bg-sky-100 text-sky-800' },
  pendiente: { label: 'Pendiente', cls: 'bg-gray-100 text-gray-700' },
  ejecutada: { label: 'Ejecutada', cls: 'bg-emerald-100 text-emerald-800' },
  bloqueada_sin_enlace: { label: 'Bloqueada: falta enlace', cls: 'bg-red-100 text-red-800' },
  pausada: { label: 'Pausada', cls: 'bg-amber-100 text-amber-800' },
  enviado: { label: 'Enviado', cls: 'bg-emerald-100 text-emerald-800' },
  error: { label: 'Error', cls: 'bg-red-100 text-red-800' },
  omitido: { label: 'Omitido', cls: 'bg-gray-100 text-gray-700' },
}

export function EstadoPill({ estado }: { estado: string }) {
  const e = ESTADOS[estado] ?? { label: estado, cls: 'bg-gray-100 text-gray-700' }
  return <span className={`pill ${e.cls}`}>{e.label}</span>
}

export function Tabs({ base, actual, items }: { base: string; actual: string; items: { id: string; label: string }[] }) {
  return (
    <div className="flex flex-wrap gap-1 border-b border-line">
      {items.map((t) => (
        <Link
          key={t.id}
          href={`${base}?tab=${t.id}`}
          className={`-mb-px rounded-t-lg border border-b-0 px-4 py-2 text-sm font-medium ${
            actual === t.id ? 'border-line bg-white text-navy' : 'border-transparent text-muted hover:text-navy'
          }`}
        >
          {t.label}
        </Link>
      ))}
    </div>
  )
}

export function Aviso({ tipo = 'info', children }: { tipo?: 'info' | 'error' | 'ok' | 'warn'; children: React.ReactNode }) {
  const cls = { info: 'bg-sky-50 border-sky-200 text-sky-900', error: 'bg-red-50 border-red-200 text-red-900', ok: 'bg-emerald-50 border-emerald-200 text-emerald-900', warn: 'bg-amber-50 border-amber-300 text-amber-900' }[tipo]
  return <div className={`rounded-lg border p-3 text-sm ${cls}`}>{children}</div>
}
