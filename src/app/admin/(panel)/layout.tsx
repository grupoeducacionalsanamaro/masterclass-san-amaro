import Link from 'next/link'
import { requireAdmin } from '@/lib/auth'
import { cerrarSesion } from '../login/actions'

export const dynamic = 'force-dynamic'

const NAV = [
  { href: '/admin', label: 'Panel' },
  { href: '/admin/masterclasses', label: 'Masterclass' },
  { href: '/admin/inscritos', label: 'Inscritos' },
  { href: '/admin/plantillas', label: 'Plantillas' },
  { href: '/admin/institutos', label: 'Institutos' },
  { href: '/admin/usuarios', label: 'Usuarios' },
  { href: '/admin/registro', label: 'Registro' },
]

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin()
  return (
    <div className="min-h-screen">
      <header className="bg-navy text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/admin" className="font-bold">
            Masterclass · Admin
          </Link>
          <nav className="flex flex-wrap gap-1 text-sm">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="rounded-md px-2.5 py-1.5 text-white/85 hover:bg-white/10 hover:text-white">
                {n.label}
              </Link>
            ))}
          </nav>
          <form action={cerrarSesion} className="ml-auto flex items-center gap-3 text-sm">
            <span className="hidden text-white/70 sm:inline">{admin.nombre}</span>
            <button className="rounded-md border border-white/30 px-2.5 py-1 hover:bg-white/10">Salir</button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  )
}
