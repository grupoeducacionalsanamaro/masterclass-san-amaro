import Link from 'next/link'
import { ArrowRight, Mail } from 'lucide-react'

/* eslint-disable @next/next/no-img-element */
export function SiteHeader() {
  return (
    <header className="glass-nav">
      <Link href="/" aria-label="Grupo Educacional San Amaro — inicio" className="flex items-center">
        <img src="/brand/logo.webp" alt="Grupo Educacional San Amaro" className="logo" width={141} height={30} />
      </Link>
      <nav aria-label="Principal">
        <Link href="/#masterclass" className="hide-m">
          Masterclass
        </Link>
        <Link href="/#como" className="hide-m">
          Cómo funciona
        </Link>
        <Link href="/#institutos" className="hide-m">
          Institutos
        </Link>
        <Link href="/inscripcion" className="btn btn-primary chico">
          Inscríbete <ArrowRight size={16} className="arrow" />
        </Link>
      </nav>
    </header>
  )
}

export function SiteFooter() {
  return (
    <footer className="footer-dark dark-zone">
      <div className="mx-auto grid max-w-[1240px] gap-10 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <img src="/brand/logo.webp" alt="Grupo Educacional San Amaro" width={188} height={40} className="h-10 w-auto" style={{ filter: 'brightness(0) invert(1)' }} />
          <p className="mt-5 max-w-sm text-[15px] leading-relaxed" style={{ color: 'rgba(245,245,243,.6)' }}>
            Formación continua para profesionales de la salud. Seis institutos especializados, un solo propósito: transformar la práctica clínica.
          </p>
        </div>
        <div>
          <p className="eyebrow mb-4" style={{ color: 'rgba(245,245,243,.45)' }}>
            Explorar
          </p>
          <ul className="grid gap-2.5 text-[15px]">
            <li>
              <Link href="/#masterclass">Próximas masterclass</Link>
            </li>
            <li>
              <Link href="/inscripcion">Inscripción</Link>
            </li>
            <li>
              <a href="https://sanamaro.cl" target="_blank" rel="noreferrer">
                sanamaro.cl
              </a>
            </li>
          </ul>
        </div>
        <div>
          <p className="eyebrow mb-4" style={{ color: 'rgba(245,245,243,.45)' }}>
            Contacto
          </p>
          <ul className="grid gap-2.5 text-[15px]">
            <li className="flex items-center gap-2">
              <Mail size={16} /> <a href="mailto:admision@sanamaro.cl">admision@sanamaro.cl</a>
            </li>
          </ul>
        </div>
      </div>
      <div className="mx-auto mt-12 flex max-w-[1240px] flex-wrap items-center justify-between gap-3 border-t pt-6 text-[13px]" style={{ borderColor: 'rgba(255,255,255,.1)', color: 'rgba(245,245,243,.45)' }}>
        <span>© {new Date().getFullYear()} Grupo Educacional San Amaro · Chile</span>
        <span>Masterclass online y gratuitas</span>
      </div>
    </footer>
  )
}
