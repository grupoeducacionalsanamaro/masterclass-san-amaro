'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Logo } from '@/components/Logo'
import { useEffect, useState } from 'react'
import { MovilPanel } from '@/components/admin/MovilPanel'
import { BarChart3, Building2, CalendarDays, Contact, CopyCheck, ExternalLink, History, LayoutDashboard, LogOut, Mail, Menu, Moon, ShieldCheck, Sun, Users, X } from 'lucide-react'

const GRUPOS: { titulo?: string; items: { href: string; label: string; icon: typeof Menu }[] }[] = [
  { items: [{ href: '/admin', label: 'Inicio', icon: LayoutDashboard }] },
  {
    titulo: 'Gestión',
    items: [
      { href: '/admin/masterclasses', label: 'Masterclass', icon: CalendarDays },
      { href: '/admin/inscritos', label: 'Inscritos', icon: Users },
      { href: '/admin/leads', label: 'Leads', icon: Contact },
      { href: '/admin/duplicados', label: 'Posibles duplicados', icon: CopyCheck },
    ],
  },
  { titulo: 'Marketing', items: [{ href: '/admin/indicadores', label: 'Indicadores', icon: BarChart3 }] },
  { titulo: 'Comunicación', items: [{ href: '/admin/plantillas', label: 'Plantillas de correo', icon: Mail }] },
  {
    titulo: 'Configuración',
    items: [
      { href: '/admin/institutos', label: 'Institutos', icon: Building2 },
      { href: '/admin/usuarios', label: 'Usuarios', icon: ShieldCheck },
      { href: '/admin/registro', label: 'Registro de cambios', icon: History },
    ],
  },
]

export function PanelShell({ nombre, salir, children }: { nombre: string; salir: () => Promise<void>; children: React.ReactNode }) {
  const pathname = usePathname()
  const [abierto, setAbierto] = useState(false)
  const [tema, setTema] = useState<'light' | 'dark'>('light')

  useEffect(() => {
    const t = localStorage.getItem('mc-tema')
    if (t === 'dark' || t === 'light') {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- lee la preferencia guardada al montar
      setTema(t)
      document.documentElement.dataset.mcTema = t
    }
  }, [])
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- cierra el menú móvil al navegar
    setAbierto(false)
  }, [pathname])
  useEffect(() => {
    const f = (e: KeyboardEvent) => e.key === 'Escape' && setAbierto(false)
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [])

  function elegirTema(t: 'light' | 'dark') {
    setTema(t)
    localStorage.setItem('mc-tema', t)
    document.documentElement.dataset.mcTema = t
  }

  const activo = (href: string) => (href === '/admin' ? pathname === '/admin' : pathname.startsWith(href))

  return (
    <div className="panel">
      <a href="#contenido" className="skip-link">
        Saltar al contenido
      </a>
      <div className={`app ${abierto ? 'menu-abierto' : ''}`} onClick={(e) => { if (abierto && e.target === e.currentTarget) setAbierto(false) }}>
        <div className="movil">
          <span className="brand" style={{ padding: 0 }}>
            <Logo alto={34} sobre="oscuro" />
          </span>
          <button type="button" className="btn" aria-expanded={abierto} aria-controls="menu-lateral" onClick={() => setAbierto((a) => !a)}>
            {abierto ? <X size={18} /> : <Menu size={18} />} Menú
          </button>
        </div>

        <aside className="side" id="menu-lateral" aria-label="Menú del panel">
          <div className="menu-cabecera">
            <span>Menú</span>
            <button type="button" className="menu-cerrar" aria-label="Cerrar menú" onClick={() => setAbierto(false)}>
              <X size={20} />
            </button>
          </div>
          <Link href="/admin" className="brand" aria-label="Grupo Educacional San Amaro — inicio del panel">
            <Logo alto={44} sobre="oscuro" etiqueta="Masterclass · Panel" />
          </Link>
          {GRUPOS.map((g, i) => (
            <div key={i}>
              {g.titulo ? <p className="nav-grupo">{g.titulo}</p> : null}
              {g.items.map((it) => (
                <Link key={it.href} href={it.href} className="nav" aria-current={activo(it.href) ? 'page' : undefined}>
                  <it.icon size={20} />
                  {it.label}
                </Link>
              ))}
            </div>
          ))}
          <Link href="/" target="_blank" className="nav" style={{ marginTop: 8 }}>
            <ExternalLink size={20} /> Ver sitio público
          </Link>

          <div className="usuario-caja">
            <span className="tema-titulo">Colores</span>
            <div className="tema-botones">
              <button type="button" className="tema-btn" aria-pressed={tema === 'light'} onClick={() => elegirTema('light')}>
                <Sun size={16} /> Claro
              </button>
              <button type="button" className="tema-btn" aria-pressed={tema === 'dark'} onClick={() => elegirTema('dark')}>
                <Moon size={16} /> Oscuro
              </button>
            </div>
            <div style={{ marginTop: 18 }}>
              <strong>{nombre}</strong>
              <span className="rol">Administración</span>
            </div>
            <form action={salir}>
              <button className="btn" type="submit">
                <LogOut size={17} /> Cerrar sesión
              </button>
            </form>
          </div>
        </aside>

        <main className="main" id="contenido">
          <MovilPanel />
          {children}
        </main>
      </div>
    </div>
  )
}
