'use client'

import { useState, useTransition } from 'react'
import { borrarDuplicadosInscritos } from '@/app/admin/(panel)/duplicados/actions'

export function BorrarDuplicados({ cantidad }: { cantidad: number }) {
  const [pend, start] = useTransition()
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null)
  const [confirmar, setConfirmar] = useState(false)

  if (cantidad === 0 && !msg) return <p className="text-sm text-muted">No hay duplicados seguros de borrar.</p>
  return (
    <div className="space-y-2">
      {!confirmar ? (
        <button type="button" className="btn btn-primary" disabled={pend || cantidad === 0} onClick={() => setConfirmar(true)}>
          Borrar duplicados ({cantidad})
        </button>
      ) : (
        <div className="rounded-lg border border-line p-3 text-sm space-y-2">
          <p>
            Se borrarán <b>{cantidad}</b> inscripción{cantidad === 1 ? '' : 'es'} repetida{cantidad === 1 ? '' : 's'}: la misma persona (mismo teléfono)
            inscrita más de una vez en la misma masterclass. Se conserva la más antigua. Las inscripciones en masterclasses distintas no se tocan.
            Quedan como «canceladas» y se pueden reactivar desde Inscritos.
          </p>
          <div className="flex gap-2">
            <button type="button" className="btn btn-primary" disabled={pend}
              onClick={() => start(async () => { const r = await borrarDuplicadosInscritos(); setMsg({ ok: r.ok, texto: r.mensaje }); setConfirmar(false) })}>
              {pend ? 'Borrando…' : 'Sí, borrar'}
            </button>
            <button type="button" className="btn btn-ghost" disabled={pend} onClick={() => setConfirmar(false)}>Cancelar</button>
          </div>
        </div>
      )}
      {msg && <p className={`text-sm ${msg.ok ? 'text-green-700' : 'text-red-600'}`}>{msg.texto}</p>}
    </div>
  )
}
