import Link from 'next/link'
import { SiteFooter, SiteHeader } from '@/components/SiteHeader'

export const metadata = { title: 'Inscripción recibida', robots: { index: false } }

export default function Gracias() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="card p-8">
          <h1 className="text-2xl font-bold text-navy">¡Inscripción recibida!</h1>
          <p className="mt-3 text-ink">Te enviamos un correo de confirmación. Revisa también tu carpeta de spam.</p>
          <p className="mt-2 text-sm text-muted">El enlace de acceso a la masterclass te llegará por correo antes del inicio.</p>
          <Link href="/" className="btn btn-primary mt-6">
            Ver otras masterclass
          </Link>
        </div>
      </main>
      <SiteFooter />
    </>
  )
}
