import Link from 'next/link'
import { imagenUrl } from '@/lib/env'
import { fechaCL, horaCL } from '@/lib/time'
import type { MasterclassPublica } from '@/lib/publico'

export function MasterclassCard({ m }: { m: MasterclassPublica }) {
  const img = imagenUrl(m.imagen_path)
  const agotada = m.cupos_disponibles <= 0
  return (
    <Link href={`/m/${m.slug}`} className="card group flex flex-col overflow-hidden transition hover:shadow-md">
      <div className="aspect-video w-full bg-gold-soft">
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={img} alt={m.titulo} className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <div className="flex h-full items-center justify-center text-sm font-medium text-navy/60">{m.instituto_nombre}</div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <span className="pill w-fit bg-gold-soft text-navy">{m.instituto_nombre}</span>
        <h3 className="text-lg font-semibold leading-snug text-navy group-hover:underline">{m.titulo}</h3>
        {m.docente ? <p className="text-sm text-muted">{m.docente}</p> : null}
        <p className="mt-auto pt-2 text-sm text-ink">
          {fechaCL(m.fecha_hora)} · {horaCL(m.fecha_hora)} hrs (hora de Chile)
        </p>
        <p className={`text-sm font-medium ${agotada ? 'text-red-700' : 'text-emerald-700'}`}>
          {agotada ? 'Cupos agotados' : `${m.cupos_disponibles} cupos disponibles`}
        </p>
      </div>
    </Link>
  )
}
