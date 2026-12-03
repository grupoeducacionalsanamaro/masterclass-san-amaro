import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, ArrowRight, Calendar, Check, Clock, MailCheck, Users, Video } from 'lucide-react'
import { InscripcionForm } from '@/components/InscripcionForm'
import { MasterclassCard } from '@/components/MasterclassCard'
import { Reveal } from '@/components/Reveal'
import { SiteFooter, SiteHeader } from '@/components/SiteHeader'
import { imagenUrl } from '@/lib/env'
import { inicial, logoInstituto } from '@/lib/institutos-marca'
import { masterclassPorSlug, proximasMasterclass } from '@/lib/publico'
import { fechaCL, fechaLarga, haIniciado, horaCL } from '@/lib/time'

/* eslint-disable @next/next/no-img-element */
export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const m = await masterclassPorSlug(slug)
  if (!m) return { title: 'Masterclass no encontrada' }
  const desc = (m.descripcion ?? `Masterclass gratuita de ${m.instituto_nombre}`).replace(/\s+/g, ' ').slice(0, 200)
  // Al compartir el enlace se muestra la imagen cargada en el panel; sin imagen, el logo de San Amaro.
  // ?v= cambia al reemplazar la imagen, para que WhatsApp y las redes no sigan mostrando la anterior.
  const version = m.imagen_path ? encodeURIComponent(m.imagen_path.split('/').pop() ?? '') : ''
  const imagen = m.imagen_path
    ? { url: `/og/m/${m.slug}?v=${version}`, width: 1200, height: 630, alt: m.titulo }
    : { url: '/brand/og-default.jpg', width: 1200, height: 630, alt: 'Grupo Educacional San Amaro' }
  return {
    title: m.titulo,
    description: desc,
    alternates: { canonical: `/m/${m.slug}` },
    openGraph: { title: m.titulo, description: desc, type: 'website', url: `/m/${m.slug}`, siteName: 'Grupo Educacional San Amaro', locale: 'es_CL', images: [imagen] },
    twitter: { card: 'summary_large_image', title: m.titulo, description: desc, images: [imagen.url] },
  }
}

export default async function MasterclassPage({ params }: Props) {
  const { slug } = await params
  const m = await masterclassPorSlug(slug) // la vista solo devuelve publicada o cerrada: el resto es 404
  if (!m) notFound()

  const img = imagenUrl(m.imagen_path)
  const logo = logoInstituto(m.instituto_nombre)
  const pasada = haIniciado(m.fecha_hora)
  const agotada = m.cupos_disponibles <= 0
  const abierta = m.estado === 'publicada' && !pasada && !agotada

  const otras = !abierta ? (await proximasMasterclass()).filter((x) => x.id !== m.id).slice(0, 3) : []
  const temario = (m.temario ?? '').split('\n').map((l) => l.replace(/^[-•*]\s*/, '').trim()).filter(Boolean)
  const fija = { id: m.id, titulo: m.titulo, fecha: fechaCL(m.fecha_hora), hora: horaCL(m.fecha_hora), instituto: m.instituto_nombre, cuposDisponibles: m.cupos_disponibles }

  return (
    <div className="site">
      <SiteHeader />

      <section className="mc-hero dark-zone">
        {img ? <img src={img} alt="" className="bg" /> : null}
        <div className="in">
          <Link href="/#masterclass" className="rise flex w-fit items-center gap-2 text-[14px] font-medium" style={{ color: 'rgba(255,255,255,.7)' }}>
            <ArrowLeft size={16} /> Todas las masterclass
          </Link>
          <div className="rise mt-7 flex w-fit items-center gap-2.5 rounded-full bg-white/10 py-1.5 pl-1.5 pr-4 text-[13.5px] font-semibold backdrop-blur" style={{ ['--d' as string]: 1 }}>
            {logo ? <img src={logo} alt="" className="size-7 rounded-full bg-white object-cover" /> : <span className="grid size-7 place-items-center rounded-full bg-white text-[12px] font-bold text-black">{inicial(m.instituto_nombre)}</span>}
            {m.instituto_nombre}
          </div>
          <h1 className="display rise mt-5 max-w-4xl text-[clamp(34px,5.6vw,72px)]" style={{ ['--d' as string]: 2 }}>
            {m.titulo}
          </h1>
          {m.docente ? (
            <p className="rise mt-4 text-[18px]" style={{ ['--d' as string]: 3, color: 'rgba(255,255,255,.75)' }}>
              con <span className="font-semibold text-white">{m.docente}</span>
            </p>
          ) : null}
          <div className="rise mt-8 flex flex-wrap gap-2.5" style={{ ['--d' as string]: 4 }}>
            <span className="fact">
              <Calendar size={16} /> <span>{fechaLarga(m.fecha_hora)}</span>
            </span>
            <span className="fact">
              <Clock size={16} /> {horaCL(m.fecha_hora)} hrs (hora de Chile) · {m.duracion_min} min
            </span>
            <span className="fact">
              <Video size={16} /> Online y gratuita
            </span>
          </div>
        </div>
      </section>

      <section className="sec !pt-12 md:!pt-16">
        <div className="sec-in grid items-start gap-10 lg:grid-cols-[1fr_440px]">
          <div className="grid gap-12">
            {m.descripcion ? (
              <Reveal>
                <p className="eyebrow mb-3 text-[color:var(--muted)]">Sobre esta masterclass</p>
                <p className="whitespace-pre-line text-[18px] leading-[1.7] text-[color:var(--ink-soft)]">{m.descripcion}</p>
              </Reveal>
            ) : null}

            {temario.length ? (
              <Reveal>
                <p className="eyebrow mb-3 text-[color:var(--muted)]">Temario</p>
                <h2 className="h-section mb-5 text-[clamp(26px,3.2vw,38px)]">
                  Lo que <em>aprenderás</em>
                </h2>
                <ul>
                  {temario.map((t, i) => (
                    <li key={i} className="check-li">
                      <span className="tick">
                        <Check size={14} strokeWidth={3} />
                      </span>
                      <span className="text-[17px]">{t}</span>
                    </li>
                  ))}
                </ul>
              </Reveal>
            ) : null}

            <Reveal>
              <div className="grid gap-4 sm:grid-cols-3">
                {[
                  { i: Video, t: 'En vivo y online', d: 'Conéctate desde donde estés.' },
                  { i: MailCheck, t: 'Enlace por correo', d: 'Lo recibes antes del inicio.' },
                  { i: Users, t: 'Cupos limitados', d: 'Reserva tu lugar a tiempo.' },
                ].map((x) => (
                  <div key={x.t} className="rounded-2xl border border-[color:var(--line)] bg-[color:var(--canvas)] p-5">
                    <span className="mb-3 grid size-10 place-items-center rounded-full bg-[#0d0d0d] text-white">
                      <x.i size={18} />
                    </span>
                    <p className="font-semibold">{x.t}</p>
                    <p className="text-[14.5px] text-[color:var(--muted)]">{x.d}</p>
                  </div>
                ))}
              </div>
            </Reveal>
          </div>

          <aside id="inscripcion" className="scroll-mt-28 lg:sticky lg:top-28">
            <div className="reg-card">
              {abierta ? (
                <>
                  <div className="mb-6 flex items-end justify-between gap-3">
                    <div>
                      <h2 className="font-display text-[28px] leading-none tracking-tight">Inscríbete gratis</h2>
                      <p className="mt-2 text-[14px] text-[color:var(--muted)]">Confirmación inmediata por correo</p>
                    </div>
                    <span className="pill p-ok whitespace-nowrap">
                      <span className="dot" /> {m.cupos_disponibles} cupos
                    </span>
                  </div>
                  <InscripcionForm fija={fija} />
                </>
              ) : (
                <div className="py-6 text-center">
                  <span className="mx-auto mb-4 grid size-14 place-items-center rounded-full bg-[color:var(--neutral-bg)]">
                    <Users size={24} />
                  </span>
                  <p className="font-display text-[26px] leading-tight">
                    {agotada && m.estado === 'publicada' && !pasada ? 'Cupos agotados' : pasada ? 'Esta masterclass ya se realizó' : 'Inscripciones cerradas'}
                  </p>
                  <p className="mx-auto mt-2 max-w-xs text-[15px] text-[color:var(--muted)]">Mira otras masterclass próximas o pide que te avisemos de nuevas fechas.</p>
                  <Link href="/inscripcion" className="btn btn-primary mt-6">
                    Avísame de nuevas fechas <ArrowRight size={17} className="arrow" />
                  </Link>
                </div>
              )}
            </div>
          </aside>
        </div>
      </section>

      {otras.length ? (
        <section className="sec sec-canvas">
          <div className="sec-in">
            <Reveal>
              <h2 className="h-section mb-9 text-[clamp(26px,3.4vw,42px)]">
                Otras <em>masterclass</em> próximas
              </h2>
            </Reveal>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {otras.map((x, i) => (
                <Reveal key={x.id} delay={i}>
                  <MasterclassCard m={x} />
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {abierta ? (
        <div className="sticky-cta">
          <span className="text-[14px] font-semibold">{m.cupos_disponibles} cupos disponibles</span>
          <a href="#inscripcion" className="btn btn-white">
            Inscribirme <ArrowRight size={17} className="arrow" />
          </a>
        </div>
      ) : null}

      <SiteFooter />
    </div>
  )
}
