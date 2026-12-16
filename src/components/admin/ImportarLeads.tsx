'use client'

import Link from 'next/link'
import { useMemo, useRef, useState } from 'react'
import { CircleCheck, FileUp, Upload } from 'lucide-react'
import { finalizarImportacion, importarLote, iniciarImportacion } from '@/app/admin/(panel)/leads/actions'
import {
  decodificarTexto,
  detectarColumnas,
  regionDeTexto,
  FUENTES,
  limpiarEmail,
  limpiarTelefono,
  mesChile,
  parsearCsv,
  parsearFecha,
  sugerirDestino,
  valoresDistintos,
  type Columnas,
  type Instituto,
  type MasterclassOpc,
  type Tabla,
} from '@/lib/leads'
import { limpiarCorreo } from '@/lib/correo'

const CAMPOS: { k: keyof Columnas; label: string; ayuda?: string }[] = [
  { k: 'nombre', label: 'Nombre' },
  { k: 'apellido', label: 'Apellido', ayuda: 'opcional' },
  { k: 'email', label: 'Correo' },
  { k: 'telefono', label: 'Teléfono / WhatsApp' },
  { k: 'asociacion', label: 'Profesión e instituto', ayuda: 'con esta columna se asocia cada persona a un instituto o masterclass' },
  { k: 'fecha', label: 'Fecha del lead', ayuda: 'opcional; si no hay, se usa la fecha de hoy' },
  { k: 'campana', label: 'Campaña', ayuda: 'opcional' },
  { k: 'ciudad', label: 'Ciudad', ayuda: 'opcional; se copia a la inscripción' },
  { k: 'region', label: 'Región', ayuda: 'opcional; se copia a la inscripción' },
]

function aTexto(v: unknown): string {
  if (v === null || v === undefined) return ''
  if (v instanceof Date) return v.toISOString()
  return String(v).trim()
}

export function ImportarLeads({ institutos, masterclasses }: { institutos: Instituto[]; masterclasses: MasterclassOpc[] }) {
  const entrada = useRef<HTMLInputElement>(null)
  const [archivo, setArchivo] = useState('')
  const [tabla, setTabla] = useState<Tabla | null>(null)
  const [cols, setCols] = useState<Columnas | null>(null)
  const [destinos, setDestinos] = useState<Record<string, string>>({})
  const [fuente, setFuente] = useState<string>('Meta Ads')
  const [fuenteOtra, setFuenteOtra] = useState('')
  const [error, setError] = useState('')
  const [leyendo, setLeyendo] = useState(false)
  const [progreso, setProgreso] = useState<{ hecho: number; total: number } | null>(null)
  const [final, setFinal] = useState<{ total: number; nuevos: number; duplicados: number; sinAsociar: number; invalidos: number; yaInscritos: number; corregidos: number; correosInvalidos: number } | null>(null)

  const opciones = useMemo(
    () =>
      institutos.map((i) => ({
        instituto: i,
        mcs: masterclasses.filter((m) => m.instituto_id === i.id && m.estado !== 'archivada').sort((a, b) => b.fecha_hora.localeCompare(a.fecha_hora)),
      })),
    [institutos, masterclasses],
  )

  function sugerencias(t: Tabla, c: Columnas): Record<string, string> {
    const out: Record<string, string> = {}
    for (const { valor } of valoresDistintos(t.filas, c.asociacion)) {
      const d = sugerirDestino(valor, institutos, masterclasses)
      out[valor] = d.masterclassId ? `mc:${d.masterclassId}` : d.institutoId ? `inst:${d.institutoId}` : ''
    }
    return out
  }

  async function leerArchivo(f: File) {
    setError('')
    setFinal(null)
    setLeyendo(true)
    try {
      let t: Tabla
      if (/\.xlsx$/i.test(f.name)) {
        const { readSheet } = await import('read-excel-file/browser')
        const filas = (await readSheet(f)) as unknown[][]
        const cab = (filas.shift() ?? []).map(aTexto)
        t = { cabecera: cab, filas: filas.filter((r) => r.some((c) => aTexto(c) !== '')).map((r) => cab.map((_, i) => aTexto(r[i]))) }
      } else if (/\.(csv|txt|tsv)$/i.test(f.name)) {
        t = parsearCsv(decodificarTexto(await f.arrayBuffer()))
      } else {
        throw new Error('Formato no compatible. Sube un archivo .csv o .xlsx (en Excel: Guardar como → CSV).')
      }
      if (!t.cabecera.length || !t.filas.length) throw new Error('El archivo no tiene filas para importar.')
      const c = detectarColumnas(t.cabecera)
      setArchivo(f.name)
      setTabla(t)
      setCols(c)
      setDestinos(sugerencias(t, c))
    } catch (e) {
      setTabla(null)
      setCols(null)
      setError(e instanceof Error ? e.message : 'No se pudo leer el archivo.')
    } finally {
      setLeyendo(false)
    }
  }

  function cambiarColumna(k: keyof Columnas, idx: number) {
    if (!cols || !tabla) return
    const nuevo = { ...cols, [k]: idx }
    setCols(nuevo)
    if (k === 'asociacion') setDestinos(sugerencias(tabla, nuevo))
  }

  const valores = useMemo(() => (tabla && cols ? valoresDistintos(tabla.filas, cols.asociacion) : []), [tabla, cols])

  const resumen = useMemo(() => {
    if (!tabla || !cols) return null
    let conCorreo = 0
    let sinContacto = 0
    let sinAsociar = 0
    for (const f of tabla.filas) {
      const e = cols.email >= 0 ? limpiarEmail(f[cols.email]) : null
      const t = cols.telefono >= 0 ? limpiarTelefono(f[cols.telefono]) : null
      if (e) conCorreo++
      if (!e && !t) sinContacto++
      const v = cols.asociacion >= 0 ? f[cols.asociacion] : ''
      if (!destinos[v]) sinAsociar++
    }
    return { conCorreo, sinContacto, sinAsociar }
  }, [tabla, cols, destinos])

  const nombreFuente = fuente === 'Otra' ? fuenteOtra.trim() : fuente
  const puedeImportar = Boolean(tabla && cols && nombreFuente && (cols.email >= 0 || cols.telefono >= 0) && !progreso && !final)

  async function importar() {
    if (!tabla || !cols) return
    setError('')
    const filas = tabla.filas.map((f) => {
      const v = cols.asociacion >= 0 ? f[cols.asociacion] : ''
      const d = destinos[v] ?? ''
      const nombre = [cols.nombre >= 0 ? f[cols.nombre] : '', cols.apellido >= 0 ? f[cols.apellido] : ''].filter(Boolean).join(' ')
      const fecha = cols.fecha >= 0 ? parsearFecha(f[cols.fecha]) : null
      return {
        nombre: nombre || null,
        email: cols.email >= 0 ? limpiarCorreo(f[cols.email]) : null, // el servidor corrige los errores de tipeo y los cuenta
        whatsapp: cols.telefono >= 0 ? limpiarTelefono(f[cols.telefono]) : null,
        profesion: v || null,
        origen: v || null,
        campana: cols.campana >= 0 ? f[cols.campana] || null : null,
        ciudad: cols.ciudad >= 0 ? f[cols.ciudad] || null : null,
        region: cols.region >= 0 ? regionDeTexto(f[cols.region]) ?? (f[cols.region] || null) : null,
        fecha: fecha ? fecha.toISOString() : null,
        masterclass_id: d.startsWith('mc:') ? d.slice(3) : null,
        instituto_id: d.startsWith('inst:') ? d.slice(5) : null,
      }
    })
    const ini = await iniciarImportacion({ archivo, fuente: nombreFuente })
    if (!ini.ok) {
      setError(ini.error)
      return
    }
    const acum = { total: filas.length, nuevos: 0, duplicados: 0, sinAsociar: 0, invalidos: 0, yaInscritos: 0, corregidos: 0, correosInvalidos: 0 }
    setProgreso({ hecho: 0, total: filas.length })
    const TAM = 400
    for (let n = 0; n < filas.length; n += TAM) {
      const r = await importarLote({ importacionId: ini.id, filas: filas.slice(n, n + TAM) })
      if (!r.ok) {
        setError(`${r.error ?? 'Error al importar'}. Lo ya cargado quedó guardado (ver «Bases importadas»); puedes eliminarlo y reintentar.`)
        setProgreso(null)
        return
      }
      acum.nuevos += r.nuevos
      acum.duplicados += r.duplicados
      acum.sinAsociar += r.sinAsociar
      acum.invalidos += r.invalidos
      acum.yaInscritos += r.yaInscritos
      acum.corregidos += r.corregidos
      acum.correosInvalidos += r.correosInvalidos
      setProgreso({ hecho: Math.min(n + TAM, filas.length), total: filas.length })
    }
    await finalizarImportacion(ini.id)
    setProgreso(null)
    setFinal(acum)
  }

  if (final) {
    return (
      <div className="card" style={{ padding: 'clamp(18px,2.4vw,30px)', display: 'grid', gap: 14 }}>
        <p style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 700, fontSize: 18 }}>
          <CircleCheck size={22} /> Importación terminada
        </p>
        <ul style={{ margin: 0, paddingLeft: 22, lineHeight: 1.8 }}>
          <li>
            <b>{final.nuevos}</b> leads nuevos guardados.
          </li>
          <li>{final.duplicados} repetidos (mismo correo o WhatsApp, ya cargados o repetidos en el archivo) y se dejaron fuera.</li>
          <li>{final.yaInscritos} ya estaban inscritos a una masterclass (mismo correo o WhatsApp) y no se cargaron como leads.</li>
          {final.corregidos > 0 && (
            <li>
              <b>{final.corregidos}</b> correos tenían un error de escritura (por ejemplo «gmail.con») y se corrigieron solos.
            </li>
          )}
          {final.correosInvalidos > 0 && <li>{final.correosInvalidos} correos eran inválidos o no existen y se cargaron sin correo (o no se cargaron, si tampoco tenían teléfono).</li>}
          <li>{final.invalidos} sin correo ni teléfono válido, no se cargaron.</li>
          <li>{final.sinAsociar} quedaron sin instituto ni masterclass (puedes verlos en la lista de leads).</li>
        </ul>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Link href="/admin/leads" className="btn btn-primary">
            Ver leads
          </Link>
          <Link href="/admin/indicadores" className="btn">
            Ir a indicadores
          </Link>
          <button type="button" className="btn" onClick={() => { setTabla(null); setCols(null); setFinal(null); setArchivo('') }}>
            Importar otro archivo
          </button>
        </div>
      </div>
    )
  }

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <section className="card" style={{ padding: 'clamp(16px,2vw,26px)', display: 'grid', gap: 12 }}>
        <h2>
          1. Elige el <em>archivo</em>
        </h2>
        <p className="muted">Lo que descargas de Meta (Administrador de anuncios → Formularios → Descargar) o desde Excel. Acepta .csv y .xlsx.</p>
        <input
          ref={entrada}
          type="file"
          accept=".csv,.tsv,.txt,.xlsx"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void leerArchivo(f)
            e.target.value = ''
          }}
        />
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary" onClick={() => entrada.current?.click()} disabled={leyendo || Boolean(progreso)}>
            <Upload size={17} /> {tabla ? 'Cambiar archivo' : 'Elegir archivo'}
          </button>
          {leyendo ? <span className="muted">Leyendo…</span> : null}
          {tabla ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <FileUp size={18} /> <b>{archivo}</b> · {tabla.filas.length} filas
            </span>
          ) : null}
        </div>
        {error ? (
          <p className="aviso err" role="alert">
            {error}
          </p>
        ) : null}
      </section>

      {tabla && cols ? (
        <>
          <section className="card" style={{ padding: 'clamp(16px,2vw,26px)', display: 'grid', gap: 14 }}>
            <h2>
              2. Revisa las <em>columnas</em>
            </h2>
            <p className="muted">Detecté las columnas automáticamente. Corrige las que no coincidan.</p>
            <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))' }}>
              {CAMPOS.map((c) => (
                <div key={c.k}>
                  <label className="label" htmlFor={`col-${c.k}`}>
                    {c.label}
                  </label>
                  <select id={`col-${c.k}`} className="input" value={cols[c.k]} onChange={(e) => cambiarColumna(c.k, Number(e.target.value))}>
                    <option value={-1}>— No usar —</option>
                    {tabla.cabecera.map((h, i) => (
                      <option key={i} value={i}>
                        {h || `(columna ${i + 1})`}
                      </option>
                    ))}
                  </select>
                  {c.ayuda ? <p className="muted" style={{ fontSize: 13, marginTop: 4 }}>{c.ayuda}</p> : null}
                </div>
              ))}
            </div>
            {cols.email < 0 && cols.telefono < 0 ? <p className="aviso err">Indica al menos la columna de correo o la de teléfono.</p> : null}
          </section>

          <section className="card" style={{ padding: 'clamp(16px,2vw,26px)', display: 'grid', gap: 14 }}>
            <h2>
              3. Asocia a <em>instituto y masterclass</em>
            </h2>
            {cols.asociacion < 0 ? (
              <>
                <p className="muted">No elegiste columna de profesión / instituto: todos los leads se asocian al mismo destino.</p>
                <DestinoSelect valor={destinos[''] ?? ''} opciones={opciones} onChange={(v) => setDestinos({ '': v })} />
              </>
            ) : (
              <>
                <p className="muted">
                  Cada valor distinto de la columna «{tabla.cabecera[cols.asociacion]}» se asocia a un instituto (por su nombre) o a una masterclass. Revisa las sugerencias y cámbialas si hace falta.
                </p>
                <div style={{ overflowX: 'auto' }}>
                  <table>
                    <thead>
                      <tr>
                        <th>Valor en el archivo</th>
                        <th>Personas</th>
                        <th>Asociar a</th>
                      </tr>
                    </thead>
                    <tbody>
                      {valores.map(({ valor, n }) => (
                        <tr key={valor || '(vacío)'}>
                          <td>{valor || <span className="muted">(vacío)</span>}</td>
                          <td>{n}</td>
                          <td style={{ minWidth: 280 }}>
                            <DestinoSelect valor={destinos[valor] ?? ''} opciones={opciones} onChange={(v) => setDestinos((d) => ({ ...d, [valor]: v }))} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          <section className="card" style={{ padding: 'clamp(16px,2vw,26px)', display: 'grid', gap: 14 }}>
            <h2>
              4. Fuente e <em>importar</em>
            </h2>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <div>
                <label className="label" htmlFor="fuente">
                  Fuente de captación
                </label>
                <select id="fuente" className="input" value={fuente} onChange={(e) => setFuente(e.target.value)}>
                  {FUENTES.map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
              </div>
              {fuente === 'Otra' ? (
                <div>
                  <label className="label" htmlFor="fuente-otra">
                    ¿Cuál?
                  </label>
                  <input id="fuente-otra" className="input" value={fuenteOtra} onChange={(e) => setFuenteOtra(e.target.value)} maxLength={60} />
                </div>
              ) : null}
            </div>
            {resumen ? (
              <p className="muted">
                {tabla.filas.length} filas · {resumen.conCorreo} con correo · {resumen.sinAsociar} sin asociar · {resumen.sinContacto} sin correo ni teléfono (no se cargarán). Quien ya esté cargado para el mismo destino, o ya esté inscrito (mismo correo o WhatsApp), se omite; el mes del lead sale de su fecha (
                {cols.fecha >= 0 ? 'columna elegida' : `hoy: ${mesChile(new Date())}`}).
              </p>
            ) : null}
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary grande" onClick={() => void importar()} disabled={!puedeImportar}>
                {progreso ? `Importando… ${progreso.hecho}/${progreso.total}` : `Importar ${tabla.filas.length - (resumen?.sinContacto ?? 0)} leads`}
              </button>
              {progreso ? (
                <progress value={progreso.hecho} max={progreso.total} style={{ width: 200 }} aria-label="Avance de la importación" />
              ) : null}
            </div>
          </section>
        </>
      ) : null}
    </div>
  )
}

function DestinoSelect({
  valor,
  opciones,
  onChange,
}: {
  valor: string
  opciones: { instituto: Instituto; mcs: MasterclassOpc[] }[]
  onChange: (v: string) => void
}) {
  return (
    <select className="input" value={valor} onChange={(e) => onChange(e.target.value)} aria-label="Destino del lead">
      <option value="">— Sin asociar —</option>
      {opciones.map(({ instituto, mcs }) => (
        <optgroup key={instituto.id} label={instituto.nombre}>
          <option value={`inst:${instituto.id}`}>Solo el instituto (sin masterclass)</option>
          {mcs.map((m) => (
            <option key={m.id} value={`mc:${m.id}`}>
              {m.titulo}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  )
}
