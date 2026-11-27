import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { JotformEmbed } from '@/components/JotformEmbed'
import { MasterclassCard } from '@/components/MasterclassCard'
import { SiteFooter, SiteHeader } from '@/components/SiteHeader'
import { imagenUrl } from '@/lib/env'
import { etiquetasMasterclass, campoLista } from '@/lib/jotform'
import { PERFILES } from '@/lib/perfiles'
import { masterclassPorSlug, proximasMasterclass } from '@/lib/publico'
import { fechaCL, haIniciado, horaCL } from '@/lib/time'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const m = await masterclassPorSlug(slug)
  if (!m) return { title: 'Masterclass no encontrada' }
  const img = imagenUrl(m.imagen_path)
  const desc = (m.descripcion ?? `Masterclass gratuita de ${m.instituto_nombre}`).slice(0, 200)
  return {
    title: m.titulo,
    description: desc,
    openGraph: { title: m.titulo, description: desc, type: 'website', images: img ? [{ url: img }] : undefined },
    twitter: { card: 'summary_large_image', title: m.titulo, description: desc, images: img ? [img] : undefined },
  }
}

export default async function MasterclassPage({ params }: Props) {
  const { slug } = await params
  const m = await masterclassPorSlug(slug) // la vista solo devuelve publicada o cerrada: el resto es 404
  if (!m) notFound()

  const img = imagenUrl(m.imagen_path)
  const pasada = haIniciado(m.fecha_hora)
  const agotada = m.cupos_disponibles <= 0
  const abierta = m.estado === 'publicada' && !pasada && !agotada
  const formId = process.env.JOTFORM_FORM_ID

  // La lista del formulario se precarga con esta masterclass (la misma etiqueta que el panel sincroniza).
  const etiqueta = etiquetasMasterclass([m]).get(m.id)!
  const params2: Record<string, string> = { masterclass_id: m.id, masterclass_slug: m.slug, instituto: m.instituto_nombre }
  for (const p of PERFILES) params2[campoLista(p.id)] = etiqueta

  const otras = !abierta ? (await proximasMasterclass()).filter((x) => x.id !== m.id).slice(0, 3) : []
  const temario = (m.temario ?? '').split('\n').map((l) => l.replace(/^[-•*]\s*/, '').trim()).filter(Boolean)

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-4 py-8">
        <Link href="/" className="text-sm text-muted hover:underline">
          ← Todas las masterclass
        </Link>

        <div className="mt-4 grid gap-8 lg:grid-cols-[1fr_420px]">
          <article>
            {img ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={img} alt={m.titulo} className="aspect-video w-full rounded-xl object-cover" />
            ) : null}
            <span className="pill mt-5 bg-gold-soft text-navy">{m.instituto_nombre}</span>
            <h1 className="mt-2 text-3xl font-bold leading-tight text-navy">{m.titulo}</h1>
            {m.docente ? <p className="mt-1 text-muted">Docente: {m.docente}</p> : null}

            <p className="mt-4 rounded-lg bg-gold-soft px-4 py-3 text-sm font-medium text-navy">
              {fechaCL(m.fecha_hora)} · {horaCL(m.fecha_hora)} hrs (hora de Chile) · {m.duracion_min} min · Online y gratuita
            </p>

            {m.descripcion ? <p className="mt-5 whitespace-pre-line leading-relaxed">{m.descripcion}</p> : null}
            {temario.length ? (
              <>
                <h2 className="mt-6 text-lg font-semibold text-navy">Temario</h2>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  {temario.map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ul>
              </>
            ) : null}
          </article>

          <aside>
            <div className="card sticky top-4 p-5">
              {abierta ? (
                <>
                  <h2 className="text-lg font-semibold text-navy">Inscríbete gratis</h2>
                  <p className="mb-3 mt-1 text-sm text-emerald-700">
                    {m.cupos_disponibles} de {m.cupos} cupos disponibles
                  </p>
                  {formId ? (
                    <JotformEmbed formId={formId} params={params2} />
                  ) : (
                    <p className="text-sm text-red-700">El formulario aún no está configurado.</p>
                  )}
                </>
              ) : (
                <div className="py-4 text-center">
                  <p className="text-lg font-semibold text-navy">
                    {agotada && m.estado === 'publicada' && !pasada ? 'Cupos agotados' : pasada ? 'Esta masterclass ya se realizó' : 'Inscripciones cerradas'}
                  </p>
                  <p className="mt-1 text-sm text-muted">Mira otras masterclass próximas.</p>
                </div>
              )}
            </div>
          </aside>
        </div>

        {otras.length ? (
          <section className="mt-12">
            <h2 className="mb-4 text-xl font-semibold text-navy">Otras masterclass próximas</h2>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {otras.map((x) => (
                <MasterclassCard key={x.id} m={x} />
              ))}
            </div>
          </section>
        ) : null}
      </main>
      <SiteFooter />
    </>
  )
}
