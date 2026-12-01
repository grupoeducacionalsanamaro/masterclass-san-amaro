'use client'

import { useEffect, useRef, useState } from 'react'
import { Check, ExternalLink, Link2, MessageCircle, Share2, Upload } from 'lucide-react'

/**
 * Botón de compartir la página pública de una masterclass: copiar enlace, WhatsApp,
 * menú nativo del dispositivo (si existe) y abrir la página.
 * El menú usa posición fija para no quedar recortado por la tabla con desplazamiento.
 */
export function CompartirMasterclass({ url, titulo, habilitado }: { url: string; titulo: string; habilitado: boolean }) {
  const [abierto, setAbierto] = useState(false)
  const [copiado, setCopiado] = useState(false)
  const [pos, setPos] = useState({ top: 0, right: 0 })
  const [hayShare, setHayShare] = useState(false)
  const btn = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- detecta soporte del navegador al montar
    setHayShare(typeof navigator !== 'undefined' && typeof navigator.share === 'function')
  }, [])

  useEffect(() => {
    if (!abierto) return
    const cerrar = () => setAbierto(false)
    const fuera = (e: MouseEvent) => {
      if (!menu.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) cerrar()
    }
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        cerrar()
        btn.current?.focus()
      }
    }
    document.addEventListener('mousedown', fuera)
    document.addEventListener('keydown', tecla)
    window.addEventListener('scroll', cerrar, true)
    window.addEventListener('resize', cerrar)
    return () => {
      document.removeEventListener('mousedown', fuera)
      document.removeEventListener('keydown', tecla)
      window.removeEventListener('scroll', cerrar, true)
      window.removeEventListener('resize', cerrar)
    }
  }, [abierto])

  function alternar() {
    if (!habilitado) return
    if (!abierto && btn.current) {
      const r = btn.current.getBoundingClientRect()
      setPos({ top: r.bottom + 8, right: Math.max(window.innerWidth - r.right, 8) })
    }
    setCopiado(false)
    setAbierto((a) => !a)
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      const t = document.createElement('textarea')
      t.value = url
      document.body.appendChild(t)
      t.select()
      document.execCommand('copy')
      t.remove()
    }
    setCopiado(true)
    setTimeout(() => setAbierto(false), 1400)
  }

  const textoWhatsApp = `${titulo}\nInscríbete gratis aquí: ${url}`

  return (
    <>
      <button
        ref={btn}
        type="button"
        className="icon-btn"
        onClick={alternar}
        disabled={!habilitado}
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-label={habilitado ? `Compartir «${titulo}»` : 'Publica la masterclass para poder compartirla'}
        title={habilitado ? 'Compartir enlace' : 'Publica la masterclass para poder compartirla'}
      >
        <Share2 size={17} />
      </button>

      {abierto ? (
        <div ref={menu} role="menu" className="menu-pop" style={{ top: pos.top, right: pos.right }}>
          <p className="menu-pop-url" title={url}>
            {url.replace(/^https?:\/\//, '')}
          </p>
          <button type="button" role="menuitem" onClick={copiar} className="menu-pop-item">
            {copiado ? <Check size={17} className="ok-ink" /> : <Link2 size={17} />}
            {copiado ? '¡Enlace copiado!' : 'Copiar enlace'}
          </button>
          <a role="menuitem" className="menu-pop-item" href={`https://wa.me/?text=${encodeURIComponent(textoWhatsApp)}`} target="_blank" rel="noreferrer" onClick={() => setAbierto(false)}>
            <MessageCircle size={17} /> Compartir por WhatsApp
          </a>
          {hayShare ? (
            <button
              type="button"
              role="menuitem"
              className="menu-pop-item"
              onClick={async () => {
                setAbierto(false)
                try {
                  await navigator.share({ title: titulo, text: titulo, url })
                } catch {
                  /* la persona canceló */
                }
              }}
            >
              <Upload size={17} /> Más opciones…
            </button>
          ) : null}
          <a role="menuitem" className="menu-pop-item" href={url} target="_blank" rel="noreferrer" onClick={() => setAbierto(false)}>
            <ExternalLink size={17} /> Abrir página pública
          </a>
        </div>
      ) : null}
    </>
  )
}
