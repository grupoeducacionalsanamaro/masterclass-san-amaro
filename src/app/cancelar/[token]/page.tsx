import { CalendarX2, CircleCheck, CircleSlash } from 'lucide-react'
import { SiteFooter, SiteHeader } from '@/components/SiteHeader'
import { createAdminClient } from '@/lib/supabase/admin'
import { fechaLarga, horaCL } from '@/lib/time'
import { cancelarCupo } from './actions'

export const metadata = { title: 'Cancelar mi cupo', robots: { index: false } }
export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function Cancelar({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ listo?: string }> }) {
  const { token } = await params
  const { listo } = await searchParams

  let contenido: React.ReactNode
  if (!UUID.test(token)) {
    contenido = <Mensaje icono="x" titulo="Enlace no válido" texto="Este enlace de cancelación no es válido." />
  } else {
    const db = createAdminClient()
    const { data: i } = await db.from('inscripciones').select('estado, masterclass:masterclasses(titulo, fecha_hora)').eq('cancel_token', token).maybeSingle()
    const m = (Array.isArray(i?.masterclass) ? i?.masterclass[0] : i?.masterclass) as { titulo: string; fecha_hora: string } | undefined

    if (!i) contenido = <Mensaje icono="x" titulo="Enlace no válido" texto="No encontramos tu inscripción." />
    else if (listo || i.estado === 'cancelada')
      contenido = <Mensaje icono="ok" titulo="Cupo cancelado" texto="Tu cupo quedó liberado para otra persona. Si fue un error, puedes volver a inscribirte mientras queden cupos." />
    else if (i.estado !== 'confirmada' || !m) contenido = <Mensaje icono="x" titulo="No hay nada que cancelar" texto="Esta inscripción no tiene un cupo activo." />
    else
      contenido = (
        <div className="text-center">
          <span className="mx-auto mb-5 grid size-16 place-items-center rounded-full bg-[color:var(--bad-bg)] text-[color:var(--bad-ink)]">
            <CalendarX2 size={28} />
          </span>
          <h1 className="display text-[clamp(28px,4.5vw,38px)]">¿Cancelar tu cupo?</h1>
          <div className="mx-auto mt-5 max-w-sm rounded-2xl bg-[color:var(--canvas)] p-4 text-left">
            <p className="font-display text-[19px] leading-tight">{m.titulo}</p>
            <p className="mt-1 text-[14.5px] text-[color:var(--muted)]">
              {fechaLarga(m.fecha_hora)} · {horaCL(m.fecha_hora)} hrs (hora de Chile)
            </p>
          </div>
          <form action={cancelarCupo} className="mt-7">
            <input type="hidden" name="token" value={token} />
            <button className="btn btn-danger grande" type="submit">
              Sí, cancelar mi cupo
            </button>
          </form>
          <p className="mt-4 text-[13.5px] text-[color:var(--muted)]">Tu lugar quedará disponible para otra persona.</p>
        </div>
      )
  }

  return (
    <div className="site">
      <SiteHeader />
      <main className="grid min-h-[100svh] place-items-center px-6 pb-16 pt-36">
        <div className="reg-card w-full max-w-xl">{contenido}</div>
      </main>
      <SiteFooter />
    </div>
  )
}

function Mensaje({ icono, titulo, texto }: { icono: 'ok' | 'x'; titulo: string; texto: string }) {
  return (
    <div className="text-center">
      <span className="mx-auto mb-5 grid size-16 place-items-center rounded-full bg-[color:var(--neutral-bg)]">{icono === 'ok' ? <CircleCheck size={28} /> : <CircleSlash size={28} />}</span>
      <h1 className="display text-[clamp(28px,4.5vw,38px)]">{titulo}</h1>
      <p className="mx-auto mt-3 max-w-sm text-[16.5px] text-[color:var(--muted)]">{texto}</p>
    </div>
  )
}
