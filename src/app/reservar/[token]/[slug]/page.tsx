import { Calendar, CircleSlash, Clock, Video } from 'lucide-react'
import { SiteFooter, SiteHeader } from '@/components/SiteHeader'
import { createAdminClient } from '@/lib/supabase/admin'
import { masterclassPorSlug } from '@/lib/publico'
import { imagenUrl } from '@/lib/env'
import { REGIONES } from '@/lib/formulario'
import { fechaLarga, haIniciado, horaCL } from '@/lib/time'
import { reservarCupo } from './actions'

export const metadata = { title: 'Reservar mi cupo', robots: { index: false } }
export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function Reservar({ params, searchParams }: { params: Promise<{ token: string; slug: string }>; searchParams: Promise<{ e?: string }> }) {
  const { token, slug } = await params
  const { e } = await searchParams

  const lead = UUID.test(token) ? (await createAdminClient().from('leads').select('nombre, email, region, ciudad').eq('baja_token', token).maybeSingle()).data : null
  const m = await masterclassPorSlug(slug)

  let contenido: React.ReactNode
  if (!lead || !m) {
    contenido = <Aviso titulo="Esta invitación ya no está activa" texto="Si ya reservaste tu cupo, revisa el correo de confirmación que te enviamos. También puedes ver las masterclass disponibles en nuestro sitio." />
  } else if (m.estado !== 'publicada' || haIniciado(m.fecha_hora) || m.cupos_disponibles <= 0 || e === 'cerrada') {
    contenido = <Aviso titulo="Esta masterclass ya no está disponible" texto="Se agotaron los cupos o ya comenzó. Mira las próximas fechas en nuestro sitio." />
  } else {
    const img = imagenUrl(m.imagen_path)
    const falta = { region: !((lead.region as string | null) ?? '').trim(), ciudad: !((lead.ciudad as string | null) ?? '').trim() }
    const primerNombre = (lead.nombre ?? '').trim().split(/\s+/)[0]
    contenido = (
      <div className="text-center">
        <h1 className="display text-[clamp(28px,4.5vw,38px)]">{primerNombre ? `${primerNombre}, ` : ''}¿reservamos tu cupo?</h1>
        <div className="mx-auto mt-5 max-w-md overflow-hidden rounded-2xl bg-[color:var(--canvas)] text-left">
          {img ? <img src={img} alt="" className="block h-auto w-full" /> : null}
          <div className="p-4">
            <p className="text-[12px] font-bold uppercase tracking-widest text-[color:var(--muted)]">{m.instituto_nombre}</p>
            <p className="font-display mt-1 text-[21px] leading-tight">{m.titulo}</p>
            <p className="mt-3 flex items-center gap-2 text-[14.5px] text-[color:var(--muted)]">
              <Calendar size={16} /> {fechaLarga(m.fecha_hora)}
            </p>
            <p className="mt-1 flex items-center gap-2 text-[14.5px] text-[color:var(--muted)]">
              <Clock size={16} /> {horaCL(m.fecha_hora)} hrs (hora de Chile) · {m.duracion_min} min
            </p>
            <p className="mt-1 flex items-center gap-2 text-[14.5px] text-[color:var(--muted)]">
              <Video size={16} /> Online y gratuita
            </p>
          </div>
        </div>
        <p className="mx-auto mt-5 max-w-sm text-[15px] text-[color:var(--muted)]">
          Usaremos los datos que ya nos diste{falta.region || falta.ciudad ? ', solo necesitamos' : ': no tienes que llenar nada más'}
          {falta.region && falta.ciudad ? ' tu región y tu ciudad.' : falta.region ? ' tu región.' : falta.ciudad ? ' tu ciudad.' : '.'} Te enviaremos la confirmación a {lead.email}.
        </p>
        {e === 'error' ? <p className="mt-3 font-semibold text-[color:var(--bad-ink)]">No pudimos reservar tu cupo. Intenta nuevamente en unos minutos.</p> : null}
        {e === 'datos' ? <p className="mt-3 font-semibold text-[color:var(--bad-ink)]">Completa tu región y tu ciudad para reservar.</p> : null}
        <form action={reservarCupo} className="mt-6">
          <input type="hidden" name="token" value={token} />
          <input type="hidden" name="slug" value={slug} />
          {falta.region || falta.ciudad ? (
            <div className="mx-auto mb-6 grid max-w-md gap-4 text-left">
              {falta.region ? (
                <div className="f-field">
                  <label htmlFor="r-region">
                    ¿En qué región resides?
                  </label>
                  <select id="r-region" name="region" required defaultValue="" className="f-input">
                    <option value="" disabled>
                      Elige tu región
                    </option>
                    {REGIONES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                    <option value="Extranjero">Resido en el extranjero</option>
                  </select>
                </div>
              ) : null}
              {falta.ciudad ? (
                <div className="f-field">
                  <label htmlFor="r-ciudad">
                    ¿En qué ciudad resides?
                  </label>
                  <input id="r-ciudad" name="ciudad" required minLength={2} maxLength={100} className="f-input" placeholder="Ej.: Viña del Mar" autoComplete="address-level2" />
                </div>
              ) : null}
            </div>
          ) : null}
          <button className="btn btn-primary grande" type="submit">
            Sí, reservar mi cupo
          </button>
        </form>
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

function Aviso({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="text-center">
      <span className="mx-auto mb-5 grid size-16 place-items-center rounded-full bg-[color:var(--neutral-bg)]">
        <CircleSlash size={28} />
      </span>
      <h1 className="display text-[clamp(28px,4.5vw,38px)]">{titulo}</h1>
      <p className="mx-auto mt-3 max-w-sm text-[16.5px] text-[color:var(--muted)]">{texto}</p>
    </div>
  )
}
