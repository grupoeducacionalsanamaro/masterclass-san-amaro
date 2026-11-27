'use client'

import { useState, useTransition } from 'react'
import { guardarMasterclass, type EstadoForm } from '@/app/admin/(panel)/masterclasses/actions'
import { PERFILES } from '@/lib/perfiles'

export interface MasterclassValores {
  id?: string
  instituto_id: string
  titulo: string
  slug: string
  docente: string
  descripcion: string
  temario: string
  fecha_hora: string // formato datetime-local, hora de Chile
  duracion_min: number
  cupos: number
  estado: string
  publico: string[]
  imagen_url?: string | null
}

export function MasterclassForm({ valores, institutos }: { valores: MasterclassValores; institutos: { id: string; nombre: string }[] }) {
  const [estado, setEstado] = useState<EstadoForm>({})
  const [pendiente, start] = useTransition()
  const [quitar, setQuitar] = useState(false)

  function enviar(e: React.FormEvent<HTMLFormElement>, confirmar = false) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    if (confirmar) fd.set('confirmar', '1')
    if (quitar) fd.set('quitar_imagen', '1')
    start(async () => {
      const r = await guardarMasterclass(fd) // si todo va bien, la acción redirige
      if (r) setEstado(r)
    })
  }

  return (
    <form onSubmit={(e) => enviar(e)} className="space-y-5">
      {valores.id ? <input type="hidden" name="id" value={valores.id} /> : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="instituto_id">Instituto</label>
          <select id="instituto_id" name="instituto_id" defaultValue={valores.instituto_id} required className="input">
            <option value="">Elige…</option>
            {institutos.map((i) => (
              <option key={i.id} value={i.id}>{i.nombre}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="estado">Estado</label>
          <select id="estado" name="estado" defaultValue={valores.estado} className="input">
            <option value="borrador">Borrador (no visible)</option>
            <option value="publicada">Publicada</option>
            <option value="cerrada">Cerrada (visible, sin formulario)</option>
            <option value="archivada">Archivada (oculta)</option>
          </select>
        </div>
      </div>

      <div>
        <label className="label" htmlFor="titulo">Título</label>
        <input id="titulo" name="titulo" defaultValue={valores.titulo} required className="input" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="slug">Slug (dirección web)</label>
          <input id="slug" name="slug" defaultValue={valores.slug} placeholder="se genera solo a partir del título" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="docente">Docente</label>
          <input id="docente" name="docente" defaultValue={valores.docente} className="input" />
        </div>
      </div>

      <div>
        <label className="label" htmlFor="descripcion">Descripción</label>
        <textarea id="descripcion" name="descripcion" defaultValue={valores.descripcion} rows={4} className="input" />
      </div>
      <div>
        <label className="label" htmlFor="temario">Temario (un punto por línea)</label>
        <textarea id="temario" name="temario" defaultValue={valores.temario} rows={4} className="input" />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor="fecha_hora">Fecha y hora (hora de Chile)</label>
          <input id="fecha_hora" name="fecha_hora" type="datetime-local" defaultValue={valores.fecha_hora} required className="input" />
        </div>
        <div>
          <label className="label" htmlFor="duracion_min">Duración (min)</label>
          <input id="duracion_min" name="duracion_min" type="number" min={5} defaultValue={valores.duracion_min} required className="input" />
        </div>
        <div>
          <label className="label" htmlFor="cupos">Cupos (la sala de Zoom admite 100)</label>
          <input id="cupos" name="cupos" type="number" min={1} defaultValue={valores.cupos} required className="input" />
        </div>
      </div>

      <fieldset>
        <legend className="label">Público objetivo (a qué perfiles se les muestra en el formulario)</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {PERFILES.map((p) => (
            <label key={p.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="publico" value={p.id} defaultChecked={valores.publico.includes(p.id)} />
              {p.nombre}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label className="label" htmlFor="imagen">Imagen (JPG/PNG/WebP, máx. 5 MB, 16:9, mínimo 1200×675)</label>
        {valores.imagen_url && !quitar ? (
          <div className="mb-2 flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={valores.imagen_url} alt="Imagen actual" className="h-20 w-36 rounded-lg object-cover" />
            <button type="button" className="btn btn-ghost" onClick={() => setQuitar(true)}>Quitar imagen</button>
          </div>
        ) : null}
        {quitar ? <p className="mb-2 text-sm text-amber-800">La imagen se quitará al guardar.</p> : null}
        <input id="imagen" name="imagen" type="file" accept="image/jpeg,image/png,image/webp" className="input" />
      </div>

      {estado.error ? <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">{estado.error}</p> : null}

      {estado.avisos?.length ? (
        <div role="alert" className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-semibold">Revisa antes de guardar:</p>
          <ul className="list-disc pl-5">
            {estado.avisos.map((a, i) => (<li key={i}>{a}</li>))}
          </ul>
          <button
            type="button"
            className="btn btn-gold"
            disabled={pendiente}
            onClick={(ev) => {
              const f = (ev.currentTarget.closest('form') as HTMLFormElement)
              enviar({ preventDefault() {}, currentTarget: f } as unknown as React.FormEvent<HTMLFormElement>, true)
            }}
          >
            Entiendo, guardar igualmente
          </button>
        </div>
      ) : null}

      <button className="btn btn-primary" disabled={pendiente}>
        {pendiente ? 'Guardando…' : valores.id ? 'Guardar cambios' : 'Crear masterclass'}
      </button>
    </form>
  )
}
