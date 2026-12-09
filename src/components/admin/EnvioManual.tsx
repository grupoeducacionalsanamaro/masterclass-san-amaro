'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { enviarManual, enviarPruebaManual } from '@/app/admin/(panel)/masterclasses/actions'
import { contarFiltro, enviarManualFiltro, plantillaGuardada, vistaPreviaCorreo } from '@/app/admin/(panel)/inscritos/actions'
import { SelectorEtiquetas } from '@/components/admin/SelectorEtiquetas'
import type { FiltrosInscritos } from '@/lib/inscritos-query'

type Tipo = 'recordatorio' | 'enlace_acceso' | 'personalizado'
const NOMBRE: Record<Tipo, string> = { recordatorio: 'recordatorio', enlace_acceso: 'enlace de acceso', personalizado: 'mensaje personalizado' }

/**
 * Envío manual (PLAN.md §9.4): modal de confirmación con plantilla, cantidad exacta de
 * destinatarios y vista previa; envío de prueba; "enlace de acceso" bloqueado sin Zoom.
 * El mensaje personalizado se puede escribir o ajustar justo antes de enviar.
 */
export function EnvioManual({
  masterclassId,
  tieneZoom,
  confirmados,
  seleccion,
  filtros,
}: {
  masterclassId: string
  tieneZoom: boolean
  confirmados: number
  seleccion: string[]
  filtros?: FiltrosInscritos
}) {
  const dlg = useRef<HTMLDialogElement>(null)
  const area = useRef<HTMLTextAreaElement>(null)
  const [tipo, setTipo] = useState<Tipo>('recordatorio')
  const [destino, setDestino] = useState<'todos' | 'seleccion' | 'filtro'>(seleccion.length ? 'seleccion' : 'todos')
  const [reenvio, setReenvio] = useState(false)
  const [conteoFiltro, setConteoFiltro] = useState<number | null>(null)
  const [previa, setPrevia] = useState<{ asunto: string; html: string; avisos: string[] } | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null)
  const [asunto, setAsunto] = useState('')
  const [cuerpo, setCuerpo] = useState('')
  const [pend, start] = useTransition()
  // El mensaje personalizado solo se ofrece cuando la base de datos ya lo soporta (existe su plantilla)
  const [hayPersonalizado, setHayPersonalizado] = useState(false)
  useEffect(() => {
    let vivo = true
    plantillaGuardada('personalizado').then((g) => vivo && setHayPersonalizado(g !== null))
    return () => {
      vivo = false
    }
  }, [])

  const personalizado = tipo === 'personalizado'
  const bloqueado = tipo === 'enlace_acceso' && !tieneZoom
  const cantidad = destino === 'todos' ? confirmados : destino === 'seleccion' ? seleccion.length : (conteoFiltro ?? 0)
  const texto = personalizado ? { asunto, cuerpo } : undefined

  function abrir(t: Tipo) {
    setTipo(t)
    setMsg(null)
    setPrevia(null)
    setReenvio(false)
    setDestino(seleccion.length ? 'seleccion' : 'todos')
    if (filtros) start(async () => setConteoFiltro(await contarFiltro(masterclassId, filtros)))
    if (t === 'personalizado') {
      setAsunto('')
      setCuerpo('')
      start(async () => {
        const g = await plantillaGuardada('personalizado')
        if (g) {
          setAsunto(g.asunto)
          setCuerpo(g.cuerpo)
        }
      })
    }
    dlg.current?.showModal()
  }

  function cargarPrevia() {
    start(async () => setPrevia(await vistaPreviaCorreo(masterclassId, tipo, texto)))
  }

  function probar() {
    start(async () => {
      const r = await enviarPruebaManual({ id: masterclassId, tipo, ...(texto ?? {}) })
      setMsg({ ok: r.ok, texto: r.mensaje })
    })
  }

  function enviar() {
    start(async () => {
      const extra = texto ?? {}
      const r =
        destino === 'filtro' && filtros
          ? await enviarManualFiltro({ id: masterclassId, tipo, filtros, reenvio, ...extra })
          : await enviarManual({ id: masterclassId, tipo, ids: destino === 'seleccion' ? seleccion : undefined, reenvio, ...extra })
      setMsg({ ok: r.ok, texto: r.mensaje })
    })
  }

  return (
    <>
      <div className="flex flex-wrap gap-2 acciones-envio">
        <button type="button" className="btn btn-primary" onClick={() => abrir('recordatorio')}>
          Enviar recordatorio
        </button>
        <button type="button" className="btn btn-gold" onClick={() => abrir('enlace_acceso')} title={tieneZoom ? '' : 'Primero carga el enlace de Zoom'}>
          Enviar enlace de acceso
        </button>
        {hayPersonalizado ? (
          <button type="button" className="btn btn-ghost" onClick={() => abrir('personalizado')}>
            Mensaje personalizado
          </button>
        ) : null}
      </div>

      <dialog ref={dlg} className="w-[min(680px,94vw)] rounded-xl p-0 backdrop:bg-black/40">
        <div className="space-y-4 p-6">
          <div className="flex items-start justify-between">
            <h2 className="text-lg font-bold text-navy">Enviar {NOMBRE[tipo]}</h2>
            <button type="button" className="text-2xl leading-none text-muted" aria-label="Cerrar" onClick={() => dlg.current?.close()}>
              ×
            </button>
          </div>

          {bloqueado ? (
            <p className="aviso err">No se puede enviar el enlace de acceso: aún no cargaste el enlace de Zoom (pestaña “Acceso Zoom”).</p>
          ) : null}

          {personalizado ? (
            <div className="space-y-3 rounded-xl border border-line p-4">
              <div>
                <label className="label" htmlFor="mp-asunto">Asunto</label>
                <input id="mp-asunto" className="input" value={asunto} onChange={(e) => setAsunto(e.target.value)} placeholder="Ej.: Un aviso sobre {masterclass}" />
              </div>
              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <label className="label !mb-0" htmlFor="mp-cuerpo">Mensaje</label>
                  <SelectorEtiquetas textarea={area} onCambio={setCuerpo} />
                </div>
                <textarea ref={area} id="mp-cuerpo" rows={9} className="input" value={cuerpo} onChange={(e) => setCuerpo(e.target.value)} placeholder="Escribe tu mensaje. Usa «Insertar etiqueta» para el nombre, la fecha o botones." />
              </div>
              <p className="text-xs text-muted">Este texto es solo para este envío. Para cambiar el texto base, ve a «Plantillas de correo» → «Mensaje personalizado».</p>
            </div>
          ) : null}

          <fieldset className="space-y-2 text-sm">
            <legend className="label">Destinatarios</legend>
            <label className="flex items-center gap-2">
              <input type="radio" checked={destino === 'todos'} onChange={() => setDestino('todos')} /> Todos los inscritos confirmados ({confirmados})
            </label>
            {filtros ? (
              <label className="flex items-center gap-2">
                <input type="radio" checked={destino === 'filtro'} onChange={() => setDestino('filtro')} /> Solo los que coinciden con el filtro activo ({conteoFiltro ?? '…'})
              </label>
            ) : null}
            <label className={`flex items-center gap-2 ${seleccion.length ? '' : 'opacity-50'}`}>
              <input type="radio" disabled={!seleccion.length} checked={destino === 'seleccion'} onChange={() => setDestino('seleccion')} /> Solo los seleccionados ({seleccion.length})
            </label>
          </fieldset>

          {!personalizado ? (
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={reenvio} onChange={(e) => setReenvio(e.target.checked)} />
              <span>
                <b>Reenviar</b> también a quienes ya recibieron este correo (por defecto no se repite).
              </span>
            </label>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-ghost" onClick={cargarPrevia} disabled={pend}>
              Ver vista previa
            </button>
            <button type="button" className="btn btn-ghost" onClick={probar} disabled={pend || bloqueado}>
              Enviarme una prueba
            </button>
          </div>

          {previa ? (
            <div className="rounded-lg border border-line">
              <p className="border-b border-line bg-paper p-2 text-sm">
                <b>Asunto:</b> {previa.asunto}
              </p>
              {previa.avisos.length ? <p className="aviso warn m-2">{previa.avisos.join(' ')}</p> : null}
              <iframe title="Vista previa del correo" srcDoc={previa.html} className="h-72 w-full" sandbox="" />
            </div>
          ) : null}

          {msg ? (
            <p role="status" className={`aviso ${msg.ok ? '' : 'err'}`}>
              {msg.texto}
            </p>
          ) : null}

          <div className="flex items-center justify-between border-t border-line pt-4">
            <p className="text-sm">
              Se enviará a <b>{cantidad}</b> {cantidad === 1 ? 'persona' : 'personas'}.
            </p>
            <button type="button" className="btn btn-primary" onClick={enviar} disabled={pend || bloqueado || cantidad === 0 || (personalizado && (!asunto.trim() || !cuerpo.trim()))}>
              {pend ? 'Enviando…' : `Confirmar y enviar a ${cantidad}`}
            </button>
          </div>
        </div>
      </dialog>
    </>
  )
}
