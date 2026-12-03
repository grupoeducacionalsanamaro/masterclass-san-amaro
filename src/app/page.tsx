import Link from 'next/link'
import { ArrowRight, CalendarDays, UserCheck, Video, BellRing } from 'lucide-react'
import { SiteFooter, SiteHeader } from '@/components/SiteHeader'
import { MasterclassCard } from '@/components/MasterclassCard'
import { Reveal } from '@/components/Reveal'
import { institutosActivos, proximasMasterclass } from '@/lib/publico'
import { inicial, logoInstituto } from '@/lib/institutos-marca'

/* eslint-disable @next/next/no-img-element */
export const dynamic = 'force-dynamic'

const AREAS = ['Medicina Estética', 'Dermoestética', 'Odontología', 'Armonización Orofacial', 'Kinesiología', 'Enfermería', 'Médicos', 'Dentistas', 'Enfermeras', 'Eventos']

const PASOS = [
  { n: '01', icon: CalendarDays, t: 'Elige tu masterclass', d: 'Filtra por instituto y revisa fecha, docente y temario de cada actividad.' },
  { n: '02', icon: UserCheck, t: 'Regístrate en un minuto', d: 'Un formulario simple en tres pasos. Tu cupo queda confirmado por correo al instante.' },
  { n: '03', icon: Video, t: 'Recibe tu enlace', d: 'Te enviamos el enlace de acceso antes del inicio, junto con un recordatorio.' },
]

export default async function Home({ searchParams }: { searchParams: Promise<{ instituto?: string }> }) {
  const { instituto } = await searchParams
  const [institutos, masterclasses] = await Promise.all([institutosActivos(), proximasMasterclass(instituto)])

  return (
    <div className="site">
      <SiteHeader />

      {/* HERO */}
      <section className="hero dark-zone">
        <video autoPlay muted loop playsInline preload="metadata" aria-hidden="true">
          <source src="/brand/hero.mp4" type="video/mp4" />
        </video>
        <div className="hero-in">
          <p className="eyebrow rise mb-6" style={{ ['--d' as string]: 1, color: 'rgba(255,255,255,.7)' }}>
            Grupo Educacional San Amaro
          </p>
          <h1 className="display rise" style={{ ['--d' as string]: 2 }}>
            Masterclass gratuitas para quienes <em>quieren evolucionar</em>
          </h1>
          <p className="rise mt-7 max-w-xl text-[18px] leading-relaxed" style={{ ['--d' as string]: 4, color: 'rgba(255,255,255,.78)' }}>
            Clases online y en vivo con docentes en ejercicio. Cupos limitados, inscripción en menos de un minuto.
          </p>
          <div className="rise mt-9 flex flex-wrap gap-3" style={{ ['--d' as string]: 6 }}>
            <a href="#masterclass" className="btn btn-white grande">
              Ver próximas masterclass
            </a>
            <Link href="/inscripcion" className="btn btn-outline-light grande">
              Avísame de nuevas fechas <ArrowRight size={18} className="arrow" />
            </Link>
          </div>
          <span className="scroll-hint rise" style={{ ['--d' as string]: 9 }}>
            Explorar
            <i />
          </span>
        </div>
      </section>

      <div className="marquee dark-zone" aria-hidden="true">
        <div className="track">
          {[0, 1].map((k) => (
            <div key={k} className="flex">
              {AREAS.map((a) => (
                <span key={a + k}>{a}</span>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* PRÓXIMAS MASTERCLASS */}
      <section id="masterclass" className="sec scroll-mt-8">
        <div className="sec-in">
          <Reveal>
            <p className="eyebrow mb-4 text-[color:var(--muted)]">Agenda</p>
            <h2 className="h-section max-w-3xl">
              Próximas <em>masterclass</em>
            </h2>
            <p className="mt-4 max-w-xl text-[17px] text-[color:var(--muted)]">Gratuitas, online y con cupos limitados. Elige la que más te interese.</p>
          </Reveal>

          <Reveal delay={1} className="mt-9">
            <nav aria-label="Filtrar por instituto" className="flex flex-wrap gap-2.5">
              <Link href="/#masterclass" scroll={false} className={`chip ${!instituto ? 'chip-on' : ''}`}>
                Todos
              </Link>
              {institutos.map((i) => (
                <Link key={i.id} href={`/?instituto=${i.slug}#masterclass`} scroll={false} className={`chip ${instituto === i.slug ? 'chip-on' : ''}`}>
                  {i.nombre}
                </Link>
              ))}
            </nav>
          </Reveal>

          {masterclasses.length === 0 ? (
            <Reveal delay={2} className="mt-10">
              <div className="rounded-[28px] border border-dashed border-[color:var(--line-strong)] bg-[color:var(--canvas)] px-6 py-16 text-center">
                <span className="mx-auto mb-5 grid size-14 place-items-center rounded-full bg-[#0d0d0d] text-white">
                  <BellRing size={24} />
                </span>
                <p className="font-display text-[26px] leading-tight">Estamos preparando nuevas fechas</p>
                <p className="mx-auto mt-2 max-w-md text-[16px] text-[color:var(--muted)]">
                  {instituto ? 'Este instituto aún no tiene masterclass programadas. ' : ''}Déjanos tus datos y te avisamos apenas se publique la próxima.
                </p>
                <Link href="/inscripcion" className="btn btn-primary grande mt-7">
                  Avísame <ArrowRight size={18} className="arrow" />
                </Link>
              </div>
            </Reveal>
          ) : (
            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {masterclasses.map((m, i) => (
                <Reveal key={m.id} delay={Math.min(i, 5)}>
                  <MasterclassCard m={m} />
                </Reveal>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* CÓMO FUNCIONA */}
      <section id="como" className="sec sec-dark dark-zone scroll-mt-8">
        <div className="sec-in">
          <Reveal>
            <p className="eyebrow mb-4" style={{ color: 'rgba(255,255,255,.55)' }}>
              Cómo funciona
            </p>
            <h2 className="h-section max-w-3xl">
              Tres pasos para <em>reservar tu lugar</em>
            </h2>
          </Reveal>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {PASOS.map((p, i) => (
              <Reveal key={p.n} tilt delay={i}>
                <div className="dark-card">
                  <span className="ico">
                    <p.icon size={22} />
                  </span>
                  <h3>{p.t}</h3>
                  <p>{p.d}</p>
                  <span className="num">{p.n}</span>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* INSTITUTOS */}
      <section id="institutos" className="sec sec-canvas scroll-mt-8">
        <div className="sec-in">
          <Reveal>
            <p className="eyebrow mb-4 text-[color:var(--muted)]">El ecosistema</p>
            <h2 className="h-section max-w-3xl">
              {institutos.length} Institutos, <em>una sola comunidad</em>
            </h2>
            <p className="mt-4 max-w-xl text-[17px] text-[color:var(--muted)]">Cada masterclass la imparte uno de nuestros institutos especializados.</p>
          </Reveal>
          <div className="mt-11 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
            {institutos.map((i, k) => {
              const logo = logoInstituto(i.nombre)
              return (
                <Reveal key={i.id} delay={k}>
                  <Link href={`/?instituto=${i.slug}#masterclass`} className="inst-logo group" aria-label={i.nombre} title={i.nombre}>
                    {logo ? (
                      <img src={logo} alt={i.nombre} loading="lazy" />
                    ) : (
                      <span className="text-center">
                        <span className="mx-auto mb-2 grid size-14 place-items-center rounded-full bg-[#0d0d0d] font-display text-[26px] text-white">{inicial(i.nombre)}</span>
                        <span className="text-[13px] font-semibold">{i.nombre}</span>
                      </span>
                    )}
                  </Link>
                </Reveal>
              )
            })}
          </div>
        </div>
      </section>

      {/* BANDA FINAL */}
      <section className="sec sec-dark dark-zone">
        <Reveal className="sec-in text-center">
          <h2 className="h-section mx-auto max-w-3xl">
            ¿Aún no ves la fecha <em>que buscabas?</em>
          </h2>
          <p className="mx-auto mt-5 max-w-lg text-[17px]" style={{ color: 'rgba(255,255,255,.65)' }}>
            Cuéntanos qué te interesa y te avisaremos cuando publiquemos nuevas masterclass para tu área.
          </p>
          <Link href="/inscripcion" className="btn btn-white grande mt-9">
            Quiero que me avisen <ArrowRight size={18} className="arrow" />
          </Link>
        </Reveal>
      </section>

      <SiteFooter />
    </div>
  )
}
