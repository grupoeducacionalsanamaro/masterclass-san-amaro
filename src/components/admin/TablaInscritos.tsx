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
      <div className="flex flex-wrap items-center gap-2">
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
      {msg ? <p role="status" className="text-sm text-emerald-800">{msg}</p> : null}

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line text-left text-muted">
            <tr>
              <th className="p-3">
                <input type="checkbox" aria-label="Seleccionar todos" checked={todos} onChange={() => setSel(todos ? new Set() : new Set(filas.map((f) => f.id)))} />
              </th>
              <th className="p-3">Nombre</th>
              <th className="p-3">Contacto</th>
              <th className="p-3">Perfil</th>
              <th className="p-3">Masterclass</th>
              <th className="p-3">Registro</th>
              <th className="p-3">Estado</th>
              <th className="p-3">Asistió</th>
              <th className="p-3">Último correo</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {filas.length === 0 ? (
              <tr><td colSpan={10} className="p-6 text-center text-muted">No hay inscritos con estos filtros.</td></tr>
            ) : (
              filas.map((f) => (
                <tr key={f.id} className="border-b border-line last:border-0 align-top">
                  <td className="p-3"><input type="checkbox" aria-label={`Seleccionar ${f.nombre}`} checked={sel.has(f.id)} onChange={() => alternar(f.id)} /></td>
                  <td className="p-3 font-medium"><Link href={`/admin/inscritos/${f.id}`} className="text-navy hover:underline">{f.nombre}</Link></td>
                  <td className="p-3"><div>{f.email}</div><div className="text-xs text-muted">{f.whatsapp}</div></td>
                  <td className="p-3">{nombrePerfil(f.perfil)}</td>
                  <td className="p-3"><div>{f.masterclass_titulo ?? <span className="text-muted">— (futura instancia)</span>}</div><div className="text-xs text-muted">{f.instituto_nombre}</div></td>
                  <td className="p-3 whitespace-nowrap">{fechaHoraCL(f.created_at)}</td>
                  <td className="p-3"><EstadoPill estado={f.estado} /></td>
                  <td className="p-3">{f.asistio === true ? 'Sí' : f.asistio === false ? 'No' : '—'}</td>
                  <td className="p-3 text-xs">{f.ultimo_envio ? fechaHoraCL(f.ultimo_envio) : '—'}<div className="text-muted">{f.recibio_recordatorio ? 'Recordatorio ✓ ' : ''}{f.recibio_enlace ? 'Enlace ✓' : ''}</div></td>
                  <td className="p-3 whitespace-nowrap">
                    {f.estado === 'confirmada' ? <button className="text-red-700 hover:underline" onClick={() => estado(f.id, 'cancelar')}>Cancelar</button> : null}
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
