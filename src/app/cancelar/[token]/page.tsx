import { SiteFooter, SiteHeader } from '@/components/SiteHeader'
import { createAdminClient } from '@/lib/supabase/admin'
import { fechaCL, horaCL } from '@/lib/time'
import { cancelarCupo } from './actions'

export const metadata = { title: 'Cancelar mi cupo', robots: { index: false } }
export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function Cancelar({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ listo?: string }> }) {
  const { token } = await params
  const { listo } = await searchParams

  let contenido: React.ReactNode
  if (!UUID.test(token)) {
    contenido = <Mensaje titulo="Enlace no válido" texto="Este enlace de cancelación no es válido." />
  } else {
    const db = createAdminClient()
    const { data: i } = await db
      .from('inscripciones')
      .select('estado, masterclass:masterclasses(titulo, fecha_hora)')
      .eq('cancel_token', token)
      .maybeSingle()
    const m = (Array.isArray(i?.masterclass) ? i?.masterclass[0] : i?.masterclass) as { titulo: string; fecha_hora: string } | undefined

    if (!i) contenido = <Mensaje titulo="Enlace no válido" texto="No encontramos tu inscripción." />
    else if (listo || i.estado === 'cancelada')
      contenido = <Mensaje titulo="Cupo cancelado" texto="Tu cupo quedó liberado para otra persona. Si fue un error, puedes volver a inscribirte mientras queden cupos." />
    else if (i.estado !== 'confirmada' || !m) contenido = <Mensaje titulo="No hay nada que cancelar" texto="Esta inscripción no tiene un cupo activo." />
    else
      contenido = (
        <div className="card p-8 text-center">
          <h1 className="text-2xl font-bold text-navy">¿Cancelar tu cupo?</h1>
          <p className="mt-3">
            {m.titulo}
            <br />
            <span className="text-sm text-muted">
              {fechaCL(m.fecha_hora)} · {horaCL(m.fecha_hora)} hrs (hora de Chile)
            </span>
          </p>
          <form action={cancelarCupo} className="mt-6">
            <input type="hidden" name="token" value={token} />
            <button className="btn btn-danger" type="submit">
              Sí, cancelar mi cupo
            </button>
          </form>
        </div>
      )
  }

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-xl px-4 py-16">{contenido}</main>
      <SiteFooter />
    </>
  )
}

function Mensaje({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="card p-8 text-center">
      <h1 className="text-2xl font-bold text-navy">{titulo}</h1>
      <p className="mt-3 text-ink">{texto}</p>
    </div>
  )
}
