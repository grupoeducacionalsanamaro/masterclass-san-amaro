import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Aviso, EstadoPill, Tabs } from '@/components/admin/ui'
import { InscritosView } from '@/components/admin/InscritosView'
import { MasterclassForm } from '@/components/admin/MasterclassForm'
import { EnvioManual } from '@/components/admin/EnvioManual'
import { createClient } from '@/lib/supabase/server'
import { imagenUrl, siteUrl } from '@/lib/env'
import { etiquetaAntes, fechaHoraCL, toInputLocal } from '@/lib/time'
import {
  agregarAutomatizacion, alternarAutomatizacion, archivarMasterclass, avisarCambioFecha, duplicarMasterclass,
  eliminarAutomatizacion, eliminarMasterclass, guardarZoom, reintentarFallidos,
} from '../actions'

type SP = Record<string, string | undefined>
const TABS = [
  { id: 'datos', label: 'Datos' },
  { id: 'inscritos', label: 'Inscritos' },
  { id: 'correos', label: 'Correos y automatización' },
  { id: 'zoom', label: 'Acceso Zoom' },
]

export default async function Detalle({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const { id } = await params
  const sp = await searchParams
  const tab = TABS.some((t) => t.id === sp.tab) ? (sp.tab as string) : 'datos'
  const supabase = await createClient()

  const [{ data: m }, { data: acceso }, { count: confirmados }] = await Promise.all([
    supabase.from('masterclasses').select('*').eq('id', id).maybeSingle(),
    supabase.from('masterclass_acceso').select('zoom_url, updated_at').eq('masterclass_id', id).maybeSingle(),
    supabase.from('inscripciones').select('id', { count: 'exact', head: true }).eq('masterclass_id', id).eq('estado', 'confirmada'),
  ])
  if (!m) notFound()
  const tieneZoom = Boolean(acceso?.zoom_url?.trim())

  return (
    <div className="space-y-5">
      <Link href="/admin/masterclasses" className="text-sm text-muted hover:underline">← Masterclass</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold text-navy">{m.titulo}</h1>
        <EstadoPill estado={m.estado} />
        <span className="text-sm text-muted">{confirmados ?? 0} / {m.cupos} cupos · {fechaHoraCL(m.fecha_hora)} (Chile)</span>
        {m.estado === 'publicada' ? <Link href={`/m/${m.slug}`} target="_blank" className="ml-auto text-sm text-navy underline">Ver página pública</Link> : null}
      </div>

      {sp.ok ? <Aviso tipo="ok">{sp.ok}</Aviso> : null}
      {sp.err ? <Aviso tipo="error">{sp.err}</Aviso> : null}

      <Tabs base={`/admin/masterclasses/${id}`} actual={tab} items={TABS} />

      {tab === 'datos' ? <TabDatos m={m} /> : null}
      {tab === 'inscritos' ? <InscritosView base={`/admin/masterclasses/${id}`} sp={{ ...sp, tab: 'inscritos' }} masterclassFija={id} tieneZoom={tieneZoom} /> : null}
      {tab === 'correos' ? <TabCorreos id={id} m={m} tieneZoom={tieneZoom} confirmados={confirmados ?? 0} /> : null}
      {tab === 'zoom' ? <TabZoom id={id} zoom={acceso?.zoom_url ?? ''} actualizado={acceso?.updated_at ?? null} /> : null}
    </div>
  )
}

/* ---------------- Datos ---------------- */

async function TabDatos({ m }: { m: Record<string, any> }) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const supabase = await createClient()
  const { data: institutos } = await supabase.from('institutos').select('id, nombre').order('orden')
  return (
    <div className="space-y-6">
      <div className="card p-6">
        <MasterclassForm
          institutos={institutos ?? []}
          valores={{
            id: m.id, instituto_id: m.instituto_id, titulo: m.titulo, slug: m.slug, docente: m.docente ?? '', descripcion: m.descripcion ?? '',
            temario: m.temario ?? '', fecha_hora: toInputLocal(m.fecha_hora), duracion_min: m.duracion_min, cupos: m.cupos, estado: m.estado,
            publico: m.publico, imagen_url: imagenUrl(m.imagen_path),
          }}
        />
      </div>

      <div className="card space-y-4 p-6">
        <h2 className="font-semibold text-navy">Otras acciones</h2>
        <div className="flex flex-wrap gap-3">
          <form action={duplicarMasterclass}>
            <input type="hidden" name="id" value={m.id} />
            <button className="btn btn-ghost">Duplicar (nueva fecha)</button>
          </form>
          {m.estado !== 'archivada' ? (
            <form action={archivarMasterclass}>
              <input type="hidden" name="id" value={m.id} />
              <button className="btn btn-ghost">Archivar</button>
            </form>
          ) : null}
        </div>
        <form action={eliminarMasterclass} className="space-y-2 border-t border-line pt-4">
          <p className="text-sm err-ink">
            <b>Eliminar</b> borra la masterclass y todas sus inscripciones y envíos. No se puede deshacer. Si solo quieres ocultarla, usa <b>Archivar</b>.
          </p>
          <input type="hidden" name="id" value={m.id} />
          <input name="confirmacion" placeholder="Escribe el título exacto para confirmar" className="input" autoComplete="off" />
          <button className="btn btn-danger">Eliminar definitivamente</button>
        </form>
      </div>
    </div>
  )
}

/* ---------------- Correos y automatización ---------------- */

async function TabCorreos({ id, m, tieneZoom, confirmados }: { id: string; m: { fecha_hora: string }; tieneZoom: boolean; confirmados: number }) {
  const supabase = await createClient()
  const { data: autos } = await supabase.from('automatizaciones').select('*').eq('masterclass_id', id).order('minutos_antes', { ascending: false })
  const { data: envios } = await supabase
    .from('envios_correo').select('id, tipo, origen, estado, reenvio, error, enviado_en, created_at, inscripcion:inscripciones(nombre, email)')
    .eq('masterclass_id', id).order('created_at', { ascending: false }).limit(60)
  const { data: resumen } = await supabase.from('envios_correo').select('tipo, estado').eq('masterclass_id', id).limit(20000)
  const conteo = new Map<string, { enviado: number; error: number }>()
  for (const r of resumen ?? []) {
    const c = conteo.get(r.tipo) ?? { enviado: 0, error: 0 }
    if (r.estado === 'enviado') c.enviado++
    if (r.estado === 'error') c.error++
    conteo.set(r.tipo, c)
  }
  const hayErrores = [...conteo.values()].some((c) => c.error > 0)

  return (
    <div className="space-y-6">
      <section className="card space-y-3 p-6">
        <h2 className="font-semibold text-navy">Envío manual</h2>
        <p className="text-sm text-muted">Para enviar solo a algunas personas, ve a la pestaña “Inscritos” y selecciónalas o filtra.</p>
        <EnvioManual masterclassId={id} tieneZoom={tieneZoom} confirmados={confirmados} seleccion={[]} />
        <form action={avisarCambioFecha} className="border-t border-line pt-3">
          <input type="hidden" name="id" value={id} />
          <button className="btn btn-ghost" disabled={!confirmados}>Avisar cambio de fecha a los inscritos ({confirmados})</button>
        </form>
      </section>

      <section className="card space-y-4 p-6">
        <h2 className="font-semibold text-navy">Automatizaciones</h2>
        <p className="text-sm text-muted">
          Hora de inicio: {fechaHoraCL(m.fecha_hora)} (hora de Chile). Los envíos automáticos nunca salen después de iniciada la masterclass. El enlace de acceso solo sale si el enlace de Zoom está cargado; si no, se bloquea y se avisa a los administradores.
        </p>
        <ul className="divide-y divide-line">
          {(autos ?? []).length === 0 ? <li className="py-3 text-sm text-muted">Sin reglas. Agrega una abajo (sugerido: recordatorio 24 h y 1 h antes).</li> : null}
          {(autos ?? []).map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
              <span className="font-medium">{a.tipo === 'enlace_acceso' ? 'Enlace de acceso' : a.tipo === 'personalizado' ? 'Mensaje personalizado' : 'Recordatorio'}</span>
              <span>{etiquetaAntes(a.minutos_antes)} antes</span>
              {a.requiere_enlace && a.tipo !== 'enlace_acceso' ? <span className="pill p-info">con enlace</span> : null}
              <EstadoPill estado={a.activa ? a.estado : 'pausada'} />
              <span className="ml-auto flex gap-2">
                {a.estado !== 'ejecutada' ? (
                  <form action={alternarAutomatizacion}>
                    <input type="hidden" name="id" value={id} /><input type="hidden" name="auto_id" value={a.id} /><input type="hidden" name="activa" value={a.activa ? '0' : '1'} />
                    <button className="btn btn-ghost">{a.activa ? 'Pausar' : 'Activar'}</button>
                  </form>
                ) : null}
                <form action={eliminarAutomatizacion}>
                  <input type="hidden" name="id" value={id} /><input type="hidden" name="auto_id" value={a.id} />
                  <button className="btn btn-ghost">Eliminar</button>
                </form>
              </span>
            </li>
          ))}
        </ul>
        <form action={agregarAutomatizacion} className="flex flex-wrap items-end gap-3 border-t border-line pt-4 text-sm">
          <input type="hidden" name="id" value={id} />
          <div><label className="label" htmlFor="a-tipo">Enviar</label>
            <select id="a-tipo" name="tipo" className="input"><option value="recordatorio">Recordatorio</option><option value="enlace_acceso">Enlace de acceso</option><option value="personalizado">Mensaje personalizado</option></select></div>
          <div><label className="label" htmlFor="a-cant">Antes del inicio</label>
            <input id="a-cant" name="cantidad" type="number" min={1} defaultValue={24} className="input w-24" /></div>
          <div><label className="label" htmlFor="a-uni">&nbsp;</label>
            <select id="a-uni" name="unidad" defaultValue="horas" className="input"><option value="minutos">minutos</option><option value="horas">horas</option><option value="dias">días</option></select></div>
          <label className="flex items-center gap-2 pb-2"><input type="checkbox" name="requiere_enlace" /> El recordatorio o mensaje exige enlace de Zoom</label>
          <button className="btn btn-primary">Agregar regla</button>
        </form>
      </section>

      <section className="card space-y-3 p-6">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-navy">Historial de envíos</h2>
          {hayErrores ? (
            <form action={reintentarFallidos}><input type="hidden" name="id" value={id} /><button className="btn btn-gold">Reintentar los fallidos</button></form>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-4 text-sm">
          {[...conteo.entries()].map(([t, c]) => (<span key={t}><b>{t}</b>: {c.enviado} enviados{c.error ? `, ${c.error} con error` : ''}</span>))}
          {conteo.size === 0 ? <span className="text-muted">Todavía no se han enviado correos.</span> : null}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-y border-line text-left text-muted"><tr><th className="p-2">Cuándo</th><th className="p-2">Tipo</th><th className="p-2">Para</th><th className="p-2">Origen</th><th className="p-2">Estado</th></tr></thead>
            <tbody>
              {(envios ?? []).map((e) => {
                const ins = (Array.isArray(e.inscripcion) ? e.inscripcion[0] : e.inscripcion) as { nombre: string; email: string } | null
                return (
                  <tr key={e.id} className="border-b border-line last:border-0">
                    <td className="p-2 whitespace-nowrap">{fechaHoraCL(e.enviado_en ?? e.created_at)}</td>
                    <td className="p-2">{e.tipo === 'personalizado' ? 'mensaje personalizado' : e.tipo}{e.reenvio && e.tipo !== 'personalizado' ? ' (reenvío)' : ''}</td>
                    <td className="p-2">{ins?.nombre}<div className="text-xs text-muted">{ins?.email}</div></td>
                    <td className="p-2">{e.origen}</td>
                    <td className="p-2"><EstadoPill estado={e.estado} />{e.error ? <div className="max-w-xs text-xs err-ink">{e.error}</div> : null}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

/* ---------------- Acceso Zoom ---------------- */

function TabZoom({ id, zoom, actualizado }: { id: string; zoom: string; actualizado: string | null }) {
  return (
    <div className="card max-w-2xl space-y-4 p-6">
      <div className="flex items-center gap-3">
        <h2 className="font-semibold text-navy">Enlace de Zoom</h2>
        {zoom ? <span className="pill p-ok">Enlace cargado</span> : <span className="pill p-warn">Enlace no cargado</span>}
      </div>
      <p className="text-sm text-muted">
        Se carga un día antes o minutos antes. <b>Nunca</b> se entrega al inscribirse ni aparece en la web pública: solo sale en los correos de recordatorio/acceso que tú envíes (o que se envíen automáticamente si ya está cargado).
        {actualizado ? ` Última actualización: ${fechaHoraCL(actualizado)}.` : ''}
      </p>
      <form action={guardarZoom} className="space-y-3">
        <input type="hidden" name="id" value={id} />
        <div>
          <label className="label" htmlFor="zoom_url">URL de la reunión</label>
          <input id="zoom_url" name="zoom_url" defaultValue={zoom} placeholder="https://us02web.zoom.us/j/…" className="input" autoComplete="off" />
        </div>
        <button className="btn btn-primary">Guardar enlace</button>
        <p className="text-xs text-muted">Déjalo vacío y guarda para quitar el enlace.</p>
      </form>
      <Aviso tipo="warn">Recomendación: activa la <b>sala de espera</b> y/o una <b>clave</b> en Zoom. Quien recibe el enlace podría reenviarlo.</Aviso>
      <p className="text-xs text-muted">Página pública: {siteUrl()}</p>
    </div>
  )
}
