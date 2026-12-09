import Link from 'next/link'
import { Download, Upload } from 'lucide-react'
import { Encabezado } from '@/components/admin/ui'
import { createClient } from '@/lib/supabase/server'
import { fechaHoraCL } from '@/lib/time'
import { eliminarImportacion } from './actions'

export const dynamic = 'force-dynamic'
const POR_PAGINA = 50

interface Lead {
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
}

export default async function Leads({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams
  const pagina = Math.max(Number(sp.pagina) || 1, 1)
  const supabase = await createClient()

  let q = supabase
    .from('captacion')
    .select('id, fecha, nombre, email, whatsapp, profesion, masterclass_titulo, instituto_nombre, fuente, ya_inscrito', { count: 'exact' })
    .eq('tipo', 'lead')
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
    supabase.from('lead_importaciones').select('id, archivo, fuente, total, nuevos, duplicados, sin_asociar, created_at').order('created_at', { ascending: false }).limit(30),
    supabase.from('institutos').select('id, nombre').order('orden').order('nombre'),
  ])
  const total = count ?? 0
  const paginas = Math.max(Math.ceil(total / POR_PAGINA), 1)
  const filtros = new URLSearchParams()
  for (const k of ['q', 'instituto', 'fuente', 'sin']) if (sp[k]) filtros.set(k, sp[k]!)
  const link = (p: number) => `/admin/leads?${new URLSearchParams({ ...Object.fromEntries(filtros), pagina: String(p) })}`
  const exportar = `/admin/indicadores/exportar?tipo=leads${filtros.toString() ? `&${filtros}` : ''}`

  return (
    <>
      <Encabezado titulo="Leads" enfasis="importados" sub="Personas que dejaron sus datos en formularios de publicidad u otras bases, asociadas a un instituto o masterclass.">
        <Link href="/admin/leads/importar" className="btn btn-primary grande">
          <Upload size={19} /> Importar base
        </Link>
        <a href={exportar} className="btn">
          <Download size={17} /> Exportar CSV
        </a>
      </Encabezado>

      <section className="card" style={{ padding: 'clamp(16px,2vw,26px)', display: 'grid', gap: 12 }}>
        <h2>
          Bases <em>importadas</em>
        </h2>
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>Archivo</th>
                <th>Fuente</th>
                <th>Fecha</th>
                <th>Filas</th>
                <th>Nuevos</th>
                <th>Repetidos</th>
                <th>Sin asociar</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {(importaciones ?? []).length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <div className="vacio">
                      <strong>Aún no importas ninguna base</strong>
                      Usa «Importar base» para cargar el archivo de tu formulario de Meta.
                    </div>
                  </td>
                </tr>
              ) : (
                (importaciones ?? []).map((i) => (
                  <tr key={i.id as string}>
                    <td>{i.archivo as string}</td>
                    <td>{i.fuente as string}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{fechaHoraCL(i.created_at as string)}</td>
                    <td>{i.total as number}</td>
                    <td>{i.nuevos as number}</td>
                    <td>{i.duplicados as number}</td>
                    <td>{i.sin_asociar as number}</td>
                    <td>
                      <form action={eliminarImportacion}>
                        <input type="hidden" name="id" value={i.id as string} />
                        <button className="btn chico" title="Borra esta carga y todos sus leads">
                          Deshacer carga
                        </button>
                      </form>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card" style={{ padding: 'clamp(16px,2vw,26px)', display: 'grid', gap: 12 }}>
        <h2>
          Lista de <em>leads</em> ({total})
        </h2>
        <form method="get" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div>
            <label className="label" htmlFor="f-q">
              Buscar
            </label>
            <input id="f-q" name="q" defaultValue={sp.q ?? ''} className="input" placeholder="Nombre o correo" />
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
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Correo</th>
                <th>WhatsApp</th>
                <th>Profesión / instituto (archivo)</th>
                <th>Instituto</th>
                <th>Masterclass</th>
                <th>Fuente</th>
                <th>Fecha</th>
                <th>Ya inscrito</th>
              </tr>
            </thead>
            <tbody>
              {((leads ?? []) as Lead[]).length === 0 ? (
                <tr>
                  <td colSpan={9}>
                    <div className="vacio">
                      <strong>Sin leads para mostrar</strong>
                    </div>
                  </td>
                </tr>
              ) : (
                ((leads ?? []) as Lead[]).map((l) => (
                  <tr key={l.id}>
                    <td>{l.nombre ?? '—'}</td>
                    <td>{l.email ?? '—'}</td>
                    <td>{l.whatsapp ?? '—'}</td>
                    <td>{l.profesion ?? '—'}</td>
                    <td>{l.instituto_nombre ?? <span className="pill p-warn">Sin asociar</span>}</td>
                    <td>{l.masterclass_titulo ?? '—'}</td>
                    <td>{l.fuente}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{fechaHoraCL(l.fecha)}</td>
                    <td>{l.ya_inscrito ? <span className="pill p-ok">Sí</span> : <span className="pill">No</span>}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {paginas > 1 ? (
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
