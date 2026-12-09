import Link from 'next/link'
import { requireAdmin } from '@/lib/auth'
import { Download, Mail, Upload } from 'lucide-react'
import { Encabezado } from '@/components/admin/ui'
import { createClient } from '@/lib/supabase/server'
import { fechaHoraCL } from '@/lib/time'
import { eliminarImportacion } from './actions'

export const dynamic = 'force-dynamic'
const POR_PAGINA = 50

interface Lead {
  tipo: 'inscrito' | 'lead'
  id: string
  fecha: string
  nombre: string | null
  email: string | null
  whatsapp: string | null
  profesion: string | null
  masterclass_titulo: string | null
  instituto_nombre: string | null
  fuente: string
  ya_inscrito: boolean
  invitado_en: string | null
  baja: boolean
}

export default async function Leads({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams
  const puedeEditar = (await requireAdmin()).rol === 'admin'
  const pagina = Math.max(Number(sp.pagina) || 1, 1)
  const supabase = await createClient()

  let q = supabase
    .from('captacion')
    .select('tipo, id, fecha, nombre, email, whatsapp, profesion, masterclass_titulo, instituto_nombre, fuente, ya_inscrito, invitado_en, baja', { count: 'exact' })
  // Un inscrito también es un lead: la lista junta ambos y se puede filtrar por origen
  if (sp.origen === 'inscrito' || sp.origen === 'lead') q = q.eq('tipo', sp.origen)
  if (sp.instituto) q = q.eq('instituto_id', sp.instituto)
  if (sp.fuente) q = q.eq('fuente', sp.fuente)
  if (sp.sin === '1') q = q.is('instituto_id', null)
  if (sp.q) {
    const t = sp.q.replace(/[%,()*]/g, ' ').trim()
    if (t) q = q.or(`nombre.ilike.%${t}%,email.ilike.%${t}%`)
  }
  q = q.order('fecha', { ascending: false }).range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1)

  const [{ data: leads, count }, { data: importaciones }, { data: institutos }] = await Promise.all([
    q,
    supabase.from('lead_importaciones').select('id, archivo, fuente, total, nuevos, duplicados, sin_asociar, ya_inscritos, created_at').order('created_at', { ascending: false }).limit(30),
    supabase.from('institutos').select('id, nombre').order('orden').order('nombre'),
  ])
  const total = count ?? 0
  const paginas = Math.max(Math.ceil(total / POR_PAGINA), 1)
  const filtros = new URLSearchParams()
  for (const k of ['q', 'instituto', 'fuente', 'sin', 'origen']) if (sp[k]) filtros.set(k, sp[k]!)
  const link = (p: number) => `/admin/leads?${new URLSearchParams({ ...Object.fromEntries(filtros), pagina: String(p) })}`
  const tipoExport = sp.origen === 'lead' ? 'leads' : sp.origen === 'inscrito' ? 'inscritos' : 'base'
  const exportFiltros = new URLSearchParams(filtros)
  exportFiltros.delete('origen')
  const exportar = `/admin/indicadores/exportar?tipo=${tipoExport}${exportFiltros.toString() ? `&${exportFiltros}` : ''}`

  return (
    <>
      <Encabezado titulo="Base de" enfasis="leads" sub="Todas las personas captadas: inscritos a las masterclass y leads importados desde formularios de publicidad u otras bases, cada uno asociado a un instituto o masterclass.">
        {puedeEditar && (
          <Link href="/admin/leads/importar" className="btn btn-primary grande">
            <Upload size={19} /> Importar base
          </Link>
        )}
        {puedeEditar && (
          <Link href="/admin/leads/invitar" className="btn">
            <Mail size={17} /> Invitar por correo
          </Link>
        )}
        <a href={exportar} className={puedeEditar ? 'btn' : 'btn btn-primary grande'}>
          <Download size={17} /> Exportar CSV
        </a>
      </Encabezado>

      <section className="card" style={{ padding: 'clamp(16px,2vw,26px)', display: 'grid', gap: 12 }}>
        <h2>
          Bases <em>importadas</em>
        </h2>
        {(importaciones ?? []).length === 0 ? (
          <div className="vacio">
            <strong>Aún no importas ninguna base</strong>
            Usa «Importar base» para cargar el archivo de tu formulario de Meta.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            {(importaciones ?? []).map((i) => (
              <div
                key={i.id as string}
                style={{ display: 'flex', gap: 14, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', padding: '12px 14px', border: '1px solid var(--line)', borderRadius: 12 }}
              >
                <div style={{ flex: '1 1 320px', minWidth: 0 }}>
                  <div style={{ fontWeight: 600, overflowWrap: 'anywhere', wordBreak: 'normal' }}>{i.archivo as string}</div>
                  <div style={{ fontSize: 14, color: 'var(--muted)', marginTop: 4 }}>
                    {fechaHoraCL(i.created_at as string)} · Fuente: {i.fuente as string}
                  </div>
                  <div style={{ fontSize: 14, marginTop: 4 }}>
                    {i.total as number} filas · <b>{i.nuevos as number} nuevos</b> · {i.duplicados as number} repetidos · {i.sin_asociar as number} sin asociar{Number(i.ya_inscritos) > 0 ? ` · ${i.ya_inscritos} ya inscritos (omitidos)` : ''}
                  </div>
                </div>
                {puedeEditar && (
                  <form action={eliminarImportacion}>
                    <input type="hidden" name="id" value={i.id as string} />
                    <button className="btn chico" title="Borra esta carga y todos sus leads">
                      Deshacer carga
                    </button>
                  </form>
                )}
              </div>
            ))}
          </div>
        )}      </section>

      <section className="card" style={{ padding: 'clamp(16px,2vw,26px)', display: 'grid', gap: 12 }}>
        <h2>
          Personas <em>captadas</em> ({total})
        </h2>
        <form method="get" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div>
            <label className="label" htmlFor="f-q">
              Buscar
            </label>
            <input id="f-q" name="q" defaultValue={sp.q ?? ''} className="input" placeholder="Nombre o correo" />
          </div>
          <div>
            <label className="label" htmlFor="f-o">
              Origen
            </label>
            <select id="f-o" name="origen" defaultValue={sp.origen ?? ''} className="input">
              <option value="">Inscritos y importados</option>
              <option value="inscrito">Solo inscritos</option>
              <option value="lead">Solo importados</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="f-i">
              Instituto
            </label>
            <select id="f-i" name="instituto" defaultValue={sp.instituto ?? ''} className="input">
              <option value="">Todos</option>
              {(institutos ?? []).map((i) => (
                <option key={i.id as string} value={i.id as string}>
                  {i.nombre as string}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="f-f">
              Fuente
            </label>
            <input id="f-f" name="fuente" defaultValue={sp.fuente ?? ''} className="input" placeholder="Ej.: Meta Ads" />
          </div>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', paddingBottom: 10 }}>
            <input type="checkbox" name="sin" value="1" defaultChecked={sp.sin === '1'} /> Solo sin asociar
          </label>
          <button className="btn btn-primary">Filtrar</button>
        </form>
        <div className="tabla-ins">
          <table>
            <thead>
              <tr>
                <th>Origen</th>
                <th>Persona</th>
                <th>Profesión</th>
                <th>Instituto y masterclass</th>
                <th>Fuente</th>
                <th>Fecha</th>
                <th>Invitación</th>
              </tr>
            </thead>
            <tbody>
              {((leads ?? []) as Lead[]).length === 0 ? (
                <tr className="vacia">
                  <td colSpan={7}>
                    <div className="vacio">
                      <strong>Sin resultados para mostrar</strong>
                    </div>
                  </td>
                </tr>
              ) : (
                ((leads ?? []) as Lead[]).map((l) => (
                  <tr key={`${l.tipo}-${l.id}`}>
                    <td data-label="Origen">{l.tipo === 'inscrito' ? <span className="pill p-ok">Inscrito</span> : <span className="pill p-info">Importado</span>}</td>
                    <td data-label="Persona" className="c-persona">
                      <div className="nombre">{l.nombre ?? '—'}</div>
                      <div className="dato">{l.email ?? '—'}</div>
                      {l.whatsapp ? <div className="dato suave">{l.whatsapp}</div> : null}
                    </td>
                    <td data-label="Profesión">{l.profesion ?? '—'}</td>
                    <td data-label="Instituto y masterclass" className="c-mc">
                      <div>{l.masterclass_titulo ?? '—'}</div>
                      <div className="dato suave">{l.instituto_nombre ?? <span className="pill p-warn">Sin asociar</span>}</div>
                    </td>
                    <td data-label="Fuente">{l.fuente}</td>
                    <td data-label="Fecha" className="c-fecha">
                      {fechaHoraCL(l.fecha)}
                    </td>
                    <td data-label="Invitación">
                      {l.tipo === 'inscrito' ? '—' : l.baja ? <span className="pill p-bad">De baja</span> : l.invitado_en ? <span className="pill p-ok">Enviada {fechaHoraCL(l.invitado_en).slice(0, 10)}</span> : <span className="pill">Sin enviar</span>}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>        {paginas > 1 ? (
          <nav style={{ display: 'flex', gap: 10, alignItems: 'center' }} aria-label="Páginas">
            {pagina > 1 ? (
              <Link className="btn chico" href={link(pagina - 1)}>
                ← Anterior
              </Link>
            ) : null}
            <span className="muted">
              Página {pagina} de {paginas}
            </span>
            {pagina < paginas ? (
              <Link className="btn chico" href={link(pagina + 1)}>
                Siguiente →
              </Link>
            ) : null}
          </nav>
        ) : null}
      </section>
    </>
  )
}
