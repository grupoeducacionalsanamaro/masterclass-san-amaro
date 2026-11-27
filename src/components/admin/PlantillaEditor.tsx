'use client'

import { useState, useTransition } from 'react'
import { guardarPlantilla, pruebaPlantilla, vistaPreviaPlantilla } from '@/app/admin/(panel)/plantillas/actions'
import { VARIABLES } from '@/lib/templates'

export function PlantillaEditor({ tipo, titulo, descripcion, asunto: a0, cuerpo: c0 }: { tipo: string; titulo: string; descripcion: string; asunto: string; cuerpo: string }) {
  const [asunto, setAsunto] = useState(a0)
  const [cuerpo, setCuerpo] = useState(c0)
  const [abierto, setAbierto] = useState(false)
  const [previa, setPrevia] = useState<{ asunto: string; html: string } | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null)
  const [pend, start] = useTransition()

  return (
    <section className="card p-5">
      <button type="button" className="flex w-full items-start justify-between text-left" onClick={() => setAbierto(!abierto)} aria-expanded={abierto}>
        <span>
          <span className="block font-semibold text-navy">{titulo}</span>
          <span className="text-sm text-muted">{descripcion}</span>
        </span>
        <span className="text-muted">{abierto ? '▲' : '▼'}</span>
      </button>

      {abierto ? (
        <div className="mt-4 space-y-3">
          <div>
            <label className="label" htmlFor={`as-${tipo}`}>Asunto</label>
            <input id={`as-${tipo}`} className="input" value={asunto} onChange={(e) => setAsunto(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor={`cu-${tipo}`}>Cuerpo</label>
            <textarea id={`cu-${tipo}`} rows={12} className="input font-mono" value={cuerpo} onChange={(e) => setCuerpo(e.target.value)} />
          </div>
          <p className="text-xs text-muted">
            Variables: {VARIABLES.map((v) => `{${v}}`).join(' ')} · Bloques: [[si_enlace]]…[[/si_enlace]] y [[no_enlace]]…[[/no_enlace]] · Botón: [boton: Texto | {'{enlace_zoom}'}] · Párrafos separados por una línea en blanco.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" disabled={pend} onClick={() => start(async () => { const r = await guardarPlantilla({ tipo, asunto, cuerpo }); setMsg({ ok: r.ok, texto: r.ok ? 'Plantilla guardada' : r.errores.join(' ') }) })}>Guardar</button>
            <button type="button" className="btn btn-ghost" disabled={pend} onClick={() => start(async () => setPrevia(await vistaPreviaPlantilla({ tipo, asunto, cuerpo })))}>Vista previa</button>
            <button type="button" className="btn btn-ghost" disabled={pend} onClick={() => start(async () => { const r = await pruebaPlantilla({ tipo, asunto, cuerpo }); setMsg({ ok: r.ok, texto: r.mensaje }) })}>Enviarme una prueba</button>
          </div>
          {msg ? <p role="status" className={`rounded-lg border p-3 text-sm ${msg.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-red-200 bg-red-50 text-red-900'}`}>{msg.texto}</p> : null}
          {previa ? (
            <div className="rounded-lg border border-line">
              <p className="border-b border-line bg-paper p-2 text-sm"><b>Asunto:</b> {previa.asunto}</p>
              <iframe title="Vista previa" srcDoc={previa.html} className="h-96 w-full" sandbox="" />
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
