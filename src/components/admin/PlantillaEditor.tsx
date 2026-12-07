'use client'

import { useRef, useState, useTransition } from 'react'
import { guardarPlantilla, pruebaPlantilla, vistaPreviaPlantilla } from '@/app/admin/(panel)/plantillas/actions'
import { SelectorEtiquetas } from '@/components/admin/SelectorEtiquetas'

export function PlantillaEditor({ tipo, titulo, descripcion, asunto: a0, cuerpo: c0 }: { tipo: string; titulo: string; descripcion: string; asunto: string; cuerpo: string }) {
  const [asunto, setAsunto] = useState(a0)
  const [cuerpo, setCuerpo] = useState(c0)
  const [abierto, setAbierto] = useState(false)
  const [previa, setPrevia] = useState<{ asunto: string; html: string } | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null)
  const [pend, start] = useTransition()
  const area = useRef<HTMLTextAreaElement>(null)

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
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <label className="label !mb-0" htmlFor={`cu-${tipo}`}>Mensaje</label>
              <SelectorEtiquetas textarea={area} onCambio={setCuerpo} />
            </div>
            <textarea ref={area} id={`cu-${tipo}`} rows={12} className="input" value={cuerpo} onChange={(e) => setCuerpo(e.target.value)} />
          </div>
          <details className="text-sm text-muted">
            <summary>¿Cómo funciona?</summary>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Con <b>Insertar etiqueta</b> agregas datos que se completan solos (nombre, fecha, hora…) y botones. Se insertan donde está el cursor.</li>
              <li>Los <b>botones</b> y los <b>enlaces</b> llevan a la dirección que indiques. También puedes pegar una dirección <code>https://…</code> y quedará como enlace.</li>
              <li>Separa los párrafos con una línea en blanco.</li>
            </ul>
          </details>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" disabled={pend} onClick={() => start(async () => { const r = await guardarPlantilla({ tipo, asunto, cuerpo }); setMsg({ ok: r.ok, texto: r.ok ? 'Plantilla guardada' : r.errores.join(' ') }) })}>Guardar</button>
            <button type="button" className="btn btn-ghost" disabled={pend} onClick={() => start(async () => setPrevia(await vistaPreviaPlantilla({ tipo, asunto, cuerpo })))}>Vista previa</button>
            <button type="button" className="btn btn-ghost" disabled={pend} onClick={() => start(async () => { const r = await pruebaPlantilla({ tipo, asunto, cuerpo }); setMsg({ ok: r.ok, texto: r.mensaje }) })}>Enviarme una prueba</button>
          </div>
          {msg ? <p role="status" className={`aviso ${msg.ok ? '' : 'err'}`}>{msg.texto}</p> : null}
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
