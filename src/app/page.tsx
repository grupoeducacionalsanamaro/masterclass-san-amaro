import Link from 'next/link'
import { SiteFooter, SiteHeader } from '@/components/SiteHeader'
import { MasterclassCard } from '@/components/MasterclassCard'
import { institutosActivos, proximasMasterclass } from '@/lib/publico'

export const dynamic = 'force-dynamic'

export default async function Home({ searchParams }: { searchParams: Promise<{ instituto?: string }> }) {
  const { instituto } = await searchParams
  const [institutos, masterclasses] = await Promise.all([institutosActivos(), proximasMasterclass(instituto)])

  return (
    <>
      <SiteHeader />
      <section className="bg-navy pb-12 pt-6 text-white">
        <div className="mx-auto max-w-5xl px-4">
          <h1 className="max-w-2xl text-3xl font-bold leading-tight sm:text-4xl">Masterclass online y gratuitas para profesionales de la salud</h1>
          <p className="mt-3 max-w-2xl text-white/80">
            Inscríbete en las próximas actividades de los institutos del Grupo Educacional San Amaro. Recibirás un correo de confirmación y, antes del inicio, el enlace de acceso.
          </p>
        </div>
      </section>

      <main className="mx-auto max-w-5xl px-4 py-8">
        <nav aria-label="Filtrar por instituto" className="mb-6 flex flex-wrap gap-2">
          <Link href="/" className={`chip ${!instituto ? 'chip-on' : ''}`}>
            Todos
          </Link>
          {institutos.map((i) => (
            <Link key={i.id} href={`/?instituto=${i.slug}`} className={`chip ${instituto === i.slug ? 'chip-on' : ''}`}>
              {i.nombre}
            </Link>
          ))}
        </nav>

        {masterclasses.length === 0 ? (
          <div className="card p-8 text-center text-muted">
            <p className="font-medium text-ink">No hay masterclass próximas{instituto ? ' para este instituto' : ''}.</p>
            <p className="mt-1 text-sm">Vuelve pronto: publicamos nuevas fechas con frecuencia.</p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {masterclasses.map((m) => (
              <MasterclassCard key={m.id} m={m} />
            ))}
          </div>
        )}
      </main>
      <SiteFooter />
    </>
  )
}
