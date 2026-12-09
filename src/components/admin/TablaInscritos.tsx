'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { cambiarEstadoInscripcion, marcarAsistencia } from '@/app/admin/(panel)/inscritos/actions'
import { EstadoPill } from '@/components/admin/ui'
import { EnvioManual } from '@/components/admin/EnvioManual'
import { nombrePerfil } from '@/lib/perfiles'
import { fechaHoraCL } from '@/lib/time'
import type { FilaInscrito, FiltrosInscritos } from '@/lib/inscritos-query'

export function TablaInscritos({
  filas,
  envio,
}: {
  filas: FilaInscrito[]
  envio?: { masterclassId: string; tieneZoom: boolean; confirmados: number; filtros: FiltrosInscritos }
}) {
  const router = useRouter()
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [msg, setMsg] = useState<string | null>(null)
  const [pend, start] = useTransition()

  const todos = filas.length > 0 && filas.every((f) => sel.has(f.id))
  const alternar = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  function asistencia(valor: boolean | null) {
    start(async () => {
      const r = await marcarAsistencia([...sel], valor)
      setMsg(r.ok ? `Asistencia actualizada (${r.n})` : 'No se pudo actualizar')
      router.refresh()
    })
  }
  function estado(id: string, accion: 'cancelar' | 'reactivar') {
    if (accion === 'cancelar' && !confirm('¿Cancelar esta inscripción? Libera el cupo.')) return
    start(async () => {
      const r = await cambiarEstadoInscripcion(id, accion)
      setMsg(r.mensaje)
      router.refresh()
    })
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 barra-acciones">
        <span className="text-sm text-muted">{sel.size} seleccionados</span>
        <button className="btn btn-ghost" disabled={!sel.size || pend} onClick={() => asistencia(true)}>Marcar asistió</button>
        <button className="btn btn-ghost" disabled={!sel.size || pend} onClick={() => asistencia(false)}>Marcar no asistió</button>
        <button className="btn btn-ghost" disabled={!sel.size || pend} onClick={() => asistencia(null)}>Quitar marca</button>
        {envio ? (
          <div className="ml-auto">
            <EnvioManual masterclassId={envio.masterclassId} tieneZoom={envio.tieneZoom} confirmados={envio.confirmados} seleccion={[...sel]} filtros={envio.filtros} />
          </div>
        ) : null}
      </div>
      {msg ? <p role="status" className="text-sm ok-ink">{msg}</p> : null}

      {/* Sin scroll horizontal: las columnas se ajustan y, en pantallas angostas, cada fila pasa a ser una tarjeta */}
      <div className="card tabla-ins">
        <table>
          <thead>
            <tr>
              <th className="c-sel">
                <input type="checkbox" aria-label="Seleccionar todos" checked={todos} onChange={() => setSel(todos ? new Set() : new Set(filas.map((f) => f.id)))} />
              </th>
              <th>Persona</th>
              <th>Perfil</th>
              <th>Masterclass</th>
              <th>Registro</th>
              <th>Estado</th>
              <th>Correos</th>
              <th aria-label="Acciones" />
            </tr>
          </thead>
          <tbody>
            {filas.length === 0 ? (
              <tr className="vacia"><td colSpan={8} className="p-6 text-center text-muted">No hay inscritos con estos filtros.</td></tr>
            ) : (
              filas.map((f) => (
                <tr key={f.id}>
                  <td className="c-sel"><input type="checkbox" aria-label={`Seleccionar ${f.nombre}`} checked={sel.has(f.id)} onChange={() => alternar(f.id)} /></td>
                  <td data-label="Persona" className="c-persona">
                    <Link href={`/admin/inscritos/${f.id}`} className="nombre">{f.nombre}</Link>
                    <div className="dato">{f.email}</div>
                    {f.whatsapp ? <div className="dato suave">{f.whatsapp}</div> : null}
                  </td>
                  <td data-label="Perfil" className="c-perfil">{nombrePerfil(f.perfil)}</td>
                  <td data-label="Masterclass" className="c-mc">
                    <div>{f.masterclass_titulo ?? <span className="text-muted">— (futura instancia)</span>}</div>
                    {f.instituto_nombre ? <div className="dato suave">{f.instituto_nombre}</div> : null}
                  </td>
                  <td data-label="Registro" className="c-fecha">{fechaHoraCL(f.created_at)}</td>
                  <td data-label="Estado">
                    <EstadoPill estado={f.estado} />
                    <div className="dato suave">Asistió: {f.asistio === true ? 'Sí' : f.asistio === false ? 'No' : '—'}</div>
                  </td>
                  <td data-label="Correos" className="c-fecha">
                    <div className="dato">{f.ultimo_envio ? fechaHoraCL(f.ultimo_envio) : '—'}</div>
                    {f.recibio_recordatorio || f.recibio_enlace ? <div className="dato suave">{[f.recibio_recordatorio ? 'Recordatorio ✓' : '', f.recibio_enlace ? 'Enlace ✓' : ''].filter(Boolean).join(' · ')}</div> : null}
                  </td>
                  <td className="c-acc">
                    {f.estado === 'confirmada' ? <button className="err-ink hover:underline" onClick={() => estado(f.id, 'cancelar')}>Cancelar</button> : null}
                    {f.estado === 'cancelada' && f.masterclass_id ? <button className="text-navy hover:underline" onClick={() => estado(f.id, 'reactivar')}>Reactivar</button> : null}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
