import Link from 'next/link'

export function SiteHeader() {
  return (
    <header className="bg-navy text-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
        <Link href="/" className="text-base font-bold tracking-wide">
          Grupo Educacional San Amaro
        </Link>
        <span className="hidden text-sm text-white/70 sm:block">Masterclass online y gratuitas</span>
      </div>
    </header>
  )
}

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-line py-8 text-center text-sm text-muted">
      © {new Date().getFullYear()} Grupo Educacional San Amaro · Chile
    </footer>
  )
}
