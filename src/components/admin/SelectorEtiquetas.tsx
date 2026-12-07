'use client'

import { useEffect, useRef, useState, type RefObject } from 'react'
import { AtSign, Link2, MousePointerClick, Plus, SquareDashed, Tag } from 'lucide-react'
import { ETIQUETAS, urlSegura, type Etiqueta } from '@/lib/templates'

const GRUPOS: { id: Etiqueta['grupo']; titulo: string; icono: typeof Tag }[] = [
  { id: 'informacion', titulo: 'Información', icono: AtSign },
  { id: 'boton', titulo: 'Botones', icono: MousePointerClick },
  { id: 'enlace', titulo: 'Enlaces', icono: Link2 },
  { id: 'bloque', titulo: 'Según el Zoom', icono: SquareDashed },
]

const ATAJOS_DIRECCION = [
  { v: '{enlace_zoom}', t: 'Zoom' },
  { v: '{enlace_cancelar}', t: 'Cancelar cupo' },
  { v: '{enlace_masterclass}', t: 'Página de la masterclass' },
]

/**
 * Botón «Insertar etiqueta»: agrega datos del participante, botones y enlaces en el punto donde
 * está el cursor del cuadro de texto (o rodea el texto seleccionado, en los bloques condicionales).
 */
export function SelectorEtiquetas({ textarea, onCambio }: { textarea: RefObject<HTMLTextAreaElement | null>; onCambio: (valor: string) => void }) {
  const [abierto, setAbierto] = useState(false)
  const [pos, setPos] = useState({ top: 0, left: 0, maxH: 420 })
  const [pidiendo, setPidiendo] = useState<Etiqueta | null>(null)
  const [texto, setTexto] = useState('')
  const [direccion, setDireccion] = useState('')
  const [error, setError] = useState('')
  const btn = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!abierto) return
    const cerrar = () => cerrarTodo()
    const fuera = (e: MouseEvent) => {
      if (!panel.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) cerrar()
    }
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        cerrar()
        btn.current?.focus()
      }
    }
    document.addEventListener('mousedown', fuera)
    document.addEventListener('keydown', tecla, true)
    window.addEventListener('resize', cerrar)
    return () => {
      document.removeEventListener('mousedown', fuera)
      document.removeEventListener('keydown', tecla, true)
      window.removeEventListener('resize', cerrar)
    }
  }, [abierto])

  function cerrarTodo() {
    setAbierto(false)
    setPidiendo(null)
    setError('')
  }

  function alternar() {
    if (!abierto && btn.current) {
      const r = btn.current.getBoundingClientRect()
      const ancho = Math.min(380, window.innerWidth - 16)
      setPos({
        top: r.bottom + 8,
        left: Math.max(8, Math.min(r.left, window.innerWidth - ancho - 8)),
        maxH: Math.max(240, window.innerHeight - r.bottom - 24),
      })
    }
    setPidiendo(null)
    setError('')
    setAbierto((a) => !a)
  }

  /** Inserta en el cursor (o rodea la selección) y deja el cursor justo después. */
  function insertar(nuevo: string, envolver?: { antes: string; despues: string }, bloque = false) {
    const ta = textarea.current
    if (!ta) return
    const ini = ta.selectionStart ?? ta.value.length
    const fin = ta.selectionEnd ?? ini
    const seleccion = ta.value.slice(ini, fin)
    let pegado = envolver ? `${envolver.antes}${seleccion}${envolver.despues}` : nuevo
    // Un botón va en su propio párrafo: se separa con líneas en blanco
    let antes = ''
    let despues = ''
    if (bloque) {
      const previo = ta.value.slice(0, ini)
      antes = previo.length === 0 || previo.endsWith('\n\n') ? '' : previo.endsWith('\n') ? '\n' : '\n\n'
      const posterior = ta.value.slice(fin)
      despues = posterior.startsWith('\n\n') ? '' : posterior.startsWith('\n') ? '\n' : '\n\n'
    }
    pegado = `${antes}${pegado}${despues}`
    const valor = ta.value.slice(0, ini) + pegado + ta.value.slice(fin)
    onCambio(valor)
    const cursor = envolver ? ini + antes.length + envolver.antes.length + seleccion.length : ini + pegado.length
    requestAnimationFrame(() => {
      ta.focus()
      ta.setSelectionRange(cursor, cursor)
    })
    cerrarTodo()
  }

  function elegir(e: Etiqueta) {
    if (e.pide) {
      const sel = textarea.current ? textarea.current.value.slice(textarea.current.selectionStart ?? 0, textarea.current.selectionEnd ?? 0) : ''
      setPidiendo(e)
      setTexto(e.pide === 'enlace' ? sel : '')
      setDireccion('')
      setError('')
      return
    }
    insertar(e.insertar, e.envolver, e.grupo === 'boton')
  }

  function confirmarPropio() {
    const t = texto.trim()
    const d = direccion.trim()
    if (!t) return setError(pidiendo?.pide === 'boton' ? 'Escribe el texto del botón.' : 'Escribe el texto del enlace.')
    if (/[\]|[\n]/.test(t)) return setError('El texto no puede llevar los símbolos ] [ | ni saltos de línea.')
    const esVariable = /^\{[a-z_]+\}$/.test(d)
    if (!esVariable && !urlSegura(d)) return setError('La dirección debe comenzar con https://, mailto: o tel: (o usa uno de los atajos).')
    const url = esVariable ? d : (urlSegura(d) ?? d)
    if (pidiendo?.pide === 'boton') insertar(`[boton: ${t} | ${url}]`, undefined, true)
    else insertar(`[${t}](${url})`)
  }

  return (
    <>
      <button ref={btn} type="button" className="btn chico" onClick={alternar} aria-haspopup="dialog" aria-expanded={abierto}>
        <Plus size={16} /> Insertar etiqueta
      </button>

      {abierto ? (
        <div ref={panel} role="dialog" aria-label="Insertar etiqueta" className="menu-pop sel-etiquetas" style={{ top: pos.top, left: pos.left, maxHeight: pos.maxH }}>
          {pidiendo ? (
            <div className="sel-form">
              <p className="sel-titulo">{pidiendo.pide === 'boton' ? 'Botón con tu propio enlace' : 'Enlace dentro del texto'}</p>
              <label htmlFor="sel-texto">{pidiendo.pide === 'boton' ? 'Texto del botón' : 'Texto que se verá'}</label>
              <input id="sel-texto" className="input" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={pidiendo.pide === 'boton' ? 'Ej.: Ver el programa' : 'Ej.: este documento'} autoFocus />
              <label htmlFor="sel-dir">A dónde lleva</label>
              <input id="sel-dir" className="input" value={direccion} onChange={(e) => setDireccion(e.target.value)} placeholder="https://…" inputMode="url" />
              <div className="sel-atajos">
                <span>o usa:</span>
                {ATAJOS_DIRECCION.map((a) => (
                  <button key={a.v} type="button" className="chip" onClick={() => setDireccion(a.v)}>
                    {a.t}
                  </button>
                ))}
              </div>
              {error ? <p className="sel-error">{error}</p> : null}
              <div className="sel-acciones">
                <button type="button" className="btn chico" onClick={() => setPidiendo(null)}>
                  Volver
                </button>
                <button type="button" className="btn btn-primary chico" onClick={confirmarPropio}>
                  Insertar
                </button>
              </div>
            </div>
          ) : (
            GRUPOS.map((g) => (
              <div key={g.id} className="sel-grupo">
                <p className="sel-titulo">
                  <g.icono size={14} /> {g.titulo}
                </p>
                {ETIQUETAS.filter((e) => e.grupo === g.id).map((e) => (
                  <button key={e.id} type="button" className="menu-pop-item sel-item" onClick={() => elegir(e)}>
                    <span>
                      <b>{e.nombre}</b>
                      <small>{e.ayuda}</small>
                    </span>
                  </button>
                ))}
              </div>
            ))
          )}
        </div>
      ) : null}
    </>
  )
}
