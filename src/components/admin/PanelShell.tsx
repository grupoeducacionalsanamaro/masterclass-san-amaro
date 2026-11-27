'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Building2, CalendarDays, ExternalLink, History, LayoutDashboard, LogOut, Mail, Menu, Moon, ShieldCheck, Sun, Users, X } from 'lucide-react'

const GRUPOS: { titulo?: string; items: { href: string; label: string; icon: typeof Menu }[] }[] = [
  { items: [{ href: '/admin', label: 'Inicio', icon: LayoutDashboard }] },
  {
    titulo: 'Gestión',
    items: [
      { href: '/admin/masterclasses', label: 'Masterclass', icon: CalendarDays },
      { href: '/admin/inscritos', label: 'Inscritos', icon: Users },
    ],
  },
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
      <div className={`app ${abierto ? 'menu-abierto' : ''}`}>
        <div className="movil">
          <span className="brand" style={{ padding: 0 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/logo-claro.webp" alt="Grupo Educacional San Amaro" width={150} height={32} style={{ height: 30, width: 'auto' }} />
          </span>
          <button type="button" className="btn" aria-expanded={abierto} aria-controls="menu-lateral" onClick={() => setAbierto((a) => !a)}>
            {abierto ? <X size={18} /> : <Menu size={18} />} Menú
          </button>
        </div>

        <aside className="side" id="menu-lateral" aria-label="Menú del panel">
          <Link href="/admin" className="brand" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 8 }} aria-label="Grupo Educacional San Amaro — inicio del panel">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/logo-claro.webp" alt="Grupo Educacional San Amaro" width={190} height={40} style={{ width: 190, height: 'auto' }} />
            <span className="nombre" style={{ color: 'var(--side-muted)', letterSpacing: '.2em' }}>Masterclass · Panel</span>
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
          {children}
        </main>
      </div>
    </div>
  )
}
