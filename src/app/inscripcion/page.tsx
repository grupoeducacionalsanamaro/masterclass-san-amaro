import { BellRing, CalendarCheck, MailCheck } from 'lucide-react'
import { InscripcionForm } from '@/components/InscripcionForm'
import { Reveal } from '@/components/Reveal'
import { SiteFooter, SiteHeader } from '@/components/SiteHeader'
import { proximasMasterclass } from '@/lib/publico'
import { fechaCL, horaCL } from '@/lib/time'

export const dynamic = 'force-dynamic'
export const metadata = {
  title: 'Inscripción',
  description: 'Inscríbete a una masterclass gratuita del Grupo Educacional San Amaro o pide que te avisemos de nuevas fechas.',
}

export default async function Inscripcion() {
  const lista = await proximasMasterclass()
  const opciones = lista
    .filter((m) => m.cupos_disponibles > 0)
    .map((m) => ({
      id: m.id,
      titulo: m.titulo,
      fecha: fechaCL(m.fecha_hora),
      hora: horaCL(m.fecha_hora),
      instituto: m.instituto_nombre,
      cuposDisponibles: m.cupos_disponibles,
      publico: m.publico,
    }))

  return (
    <div className="site">
      <SiteHeader />
      <section className="mc-hero dark-zone">
        <div className="in !pb-24">
          <p className="eyebrow rise mb-5" style={{ color: 'rgba(255,255,255,.6)' }}>
            Inscripción
          </p>
          <h1 className="display rise max-w-3xl text-[clamp(36px,6vw,76px)]" style={{ ['--d' as string]: 1 }}>
            Reserva tu lugar o <em>pide que te avisemos</em>
          </h1>
          <p className="rise mt-6 max-w-xl text-[18px]" style={{ ['--d' as string]: 3, color: 'rgba(255,255,255,.72)' }}>
            Cuéntanos quién eres y te mostramos las masterclass pensadas para tu perfil.
          </p>
        </div>
      </section>

      <section className="sec !pt-0">
        <div className="sec-in grid items-start gap-12 lg:grid-cols-[1fr_520px]">
          <Reveal className="order-2 grid gap-5 lg:order-1 lg:pt-16">
            {[
              { i: CalendarCheck, t: 'Cupo confirmado al instante', d: 'Recibes un correo con todos los detalles y el botón para agregarla a tu calendario.' },
              { i: MailCheck, t: 'Enlace antes del inicio', d: 'Te enviamos el enlace de acceso y un recordatorio. Nunca se publica en la web.' },
              { i: BellRing, t: 'Te avisamos de lo nuevo', d: 'Si aún no hay una fecha para tu área, déjanos tus datos y te escribimos apenas la publiquemos.' },
            ].map((x) => (
              <div key={x.t} className="flex gap-4">
                <span className="grid size-12 flex-none place-items-center rounded-full bg-[#0d0d0d] text-white">
                  <x.i size={20} />
                </span>
                <div>
                  <p className="text-[18px] font-semibold">{x.t}</p>
                  <p className="text-[15.5px] text-[color:var(--muted)]">{x.d}</p>
                </div>
              </div>
            ))}
          </Reveal>
          <div className="relative z-10 order-1 -mt-14 lg:order-2">
            <div className="reg-card">
              <InscripcionForm opciones={opciones} />
            </div>
          </div>
        </div>
      </section>
      <SiteFooter />
    </div>
  )
}
