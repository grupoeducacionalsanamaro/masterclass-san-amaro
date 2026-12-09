import { CircleCheck, CircleSlash, MailX } from 'lucide-react'
import { SiteFooter, SiteHeader } from '@/components/SiteHeader'
import { createAdminClient } from '@/lib/supabase/admin'
import { darseDeBaja } from './actions'

export const metadata = { title: 'Darme de baja', robots: { index: false } }
export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function Baja({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ listo?: string }> }) {
  const { token } = await params
  const { listo } = await searchParams
  let estado: 'invalido' | 'baja' | 'activo' = 'invalido'
  if (UUID.test(token)) {
    const { data } = await createAdminClient().from('leads').select('baja').eq('baja_token', token).maybeSingle()
    if (data) estado = listo || data.baja ? 'baja' : 'activo'
  }

  const icono = (c: React.ReactNode) => <span className="mx-auto mb-5 grid size-16 place-items-center rounded-full bg-[color:var(--neutral-bg)]">{c}</span>
  const contenido =
    estado === 'activo' ? (
      <div className="text-center">
        {icono(<MailX size={28} />)}
        <h1 className="display text-[clamp(28px,4.5vw,38px)]">¿Dejar de recibir invitaciones?</h1>
        <p className="mx-auto mt-3 max-w-sm text-[16.5px] text-[color:var(--muted)]">No te enviaremos más invitaciones a masterclass por correo.</p>
        <form action={darseDeBaja} className="mt-7">
          <input type="hidden" name="token" value={token} />
          <button className="btn btn-primary grande" type="submit">
            Sí, darme de baja
          </button>
        </form>
      </div>
    ) : estado === 'baja' ? (
      <div className="text-center">
        {icono(<CircleCheck size={28} />)}
        <h1 className="display text-[clamp(28px,4.5vw,38px)]">Listo, quedaste de baja</h1>
        <p className="mx-auto mt-3 max-w-sm text-[16.5px] text-[color:var(--muted)]">No volverás a recibir invitaciones a masterclass por correo.</p>
      </div>
    ) : (
      <div className="text-center">
        {icono(<CircleSlash size={28} />)}
        <h1 className="display text-[clamp(28px,4.5vw,38px)]">Enlace no válido</h1>
        <p className="mx-auto mt-3 max-w-sm text-[16.5px] text-[color:var(--muted)]">No pudimos encontrar este enlace.</p>
      </div>
    )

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
