import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { consultaInscritos, filtrosDesdeParams, POR_PAGINA, type FilaInscrito } from '@/lib/inscritos-query'
import { PERFILES } from '@/lib/perfiles'
import { TablaInscritos } from './TablaInscritos'

type SP = Record<string, string | undefined>

/** Tabla de inscritos con filtros combinables (§9.3). Si hay `masterclassFija`, se limita a esa y habilita el envío manual. */
export async function InscritosView({ base, sp, masterclassFija, tieneZoom }: { base: string; sp: SP; masterclassFija?: string; tieneZoom?: boolean }) {
  const supabase = await createClient()
  const filtros = { ...filtrosDesdeParams(sp), ...(masterclassFija ? { masterclass: masterclassFija } : {}) }
  const [{ data, count }, { data: institutos }, { data: masterclasses }] = await Promise.all([
    consultaInscritos(supabase, filtros),
    supabase.from('institutos').select('id, nombre').order('orden'),
    masterclassFija ? Promise.resolve({ data: [] }) : supabase.from('masterclasses').select('id, titulo').order('fecha_hora', { ascending: false }).limit(200),
  ])
  const filas = (data ?? []) as unknown as FilaInscrito[]
  const total = count ?? 0
  const pagina = filtros.pagina ?? 1
  const paginas = Math.max(Math.ceil(total / POR_PAGINA), 1)

  let confirmados = 0
  if (masterclassFija) {
    const r = await supabase.from('inscripciones').select('id', { count: 'exact', head: true }).eq('masterclass_id', masterclassFija).eq('estado', 'confirmada')
    confirmados = r.count ?? 0
  }

  const params = (extra: Record<string, string>) => {
    const q = new URLSearchParams()
    for (const [k, v] of Object.entries(sp)) if (v && !['pagina', 'ok', 'err'].includes(k)) q.set(k, v)
    for (const [k, v] of Object.entries(extra)) q.set(k, v)
    return q.toString()
  }
  const exportQs = new URLSearchParams()
  for (const [k, v] of Object.entries(sp)) if (v && !['pagina', 'ok', 'err', 'tab'].includes(k)) exportQs.set(k, v)
  if (masterclassFija) exportQs.set('masterclass', masterclassFija)

  return (
    <div className="space-y-4">
      <form method="get" className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        {sp.tab ? <input type="hidden" name="tab" value={sp.tab} /> : null}
        <input name="q" defaultValue={sp.q} placeholder="Buscar nombre o correo" className="input lg:col-span-2" />
        {!masterclassFija ? (
          <select name="masterclass" defaultValue={sp.masterclass ?? ''} className="input">
            <option value="">Todas las masterclass</option>
            {(masterclasses ?? []).map((m) => (<option key={m.id} value={m.id}>{m.titulo}</option>))}
          </select>
        ) : null}
        {!masterclassFija ? (
          <select name="instituto" defaultValue={sp.instituto ?? ''} className="input">
            <option value="">Todos los institutos</option>
            {(institutos ?? []).map((i) => (<option key={i.id} value={i.id}>{i.nombre}</option>))}
          </select>
        ) : null}
        <select name="perfil" defaultValue={sp.perfil ?? ''} className="input">
          <option value="">Todos los perfiles</option>
          {PERFILES.map((p) => (<option key={p.id} value={p.id}>{p.nombre}</option>))}
        </select>
        <select name="estado" defaultValue={sp.estado ?? ''} className="input">
          <option value="">Todos los estados</option>
          <option value="confirmada">Confirmada</option>
          <option value="cancelada">Cancelada</option>
          <option value="sin_cupo">Sin cupo</option>
          <option value="interesado">Interesado (futura instancia)</option>
        </select>
        <select name="asistencia" defaultValue={sp.asistencia ?? ''} className="input">
          <option value="">Asistencia: todas</option>
          <option value="si">Asistió</option>
          <option value="no">No asistió</option>
          <option value="sin">Sin marcar</option>
        </select>
        <select name="recordatorio" defaultValue={sp.recordatorio ?? ''} className="input">
          <option value="">Recordatorio: todos</option>
          <option value="si">Recibió recordatorio</option>
          <option value="no">No lo recibió</option>
        </select>
        <select name="enlace" defaultValue={sp.enlace ?? ''} className="input">
          <option value="">Enlace: todos</option>
          <option value="si">Recibió enlace</option>
          <option value="no">No lo recibió</option>
        </select>
        <input type="date" name="desde" defaultValue={sp.desde} className="input" aria-label="Registro desde" />
        <input type="date" name="hasta" defaultValue={sp.hasta} className="input" aria-label="Registro hasta" />
        <select name="orden" defaultValue={sp.orden ?? 'reciente'} className="input">
          <option value="reciente">Más recientes</option>
          <option value="antiguo">Más antiguos</option>
          <option value="nombre">Nombre A-Z</option>
          <option value="email">Correo A-Z</option>
        </select>
        <div className="flex gap-2 lg:col-span-4">
          <button className="btn btn-primary">Filtrar</button>
          <Link href={base} className="btn btn-ghost">Limpiar</Link>
          <a href={`/admin/inscritos/exportar?${exportQs.toString()}`} className="btn btn-ghost ml-auto">Exportar CSV ({total})</a>
        </div>
      </form>

      <p className="text-sm text-muted">{total} resultados</p>
      <TablaInscritos
        filas={filas}
        envio={masterclassFija ? { masterclassId: masterclassFija, tieneZoom: Boolean(tieneZoom), confirmados, filtros } : undefined}
      />

      {paginas > 1 ? (
        <nav className="flex items-center justify-center gap-3 text-sm" aria-label="Paginación">
          {pagina > 1 ? <Link className="btn btn-ghost" href={`${base}?${params({ pagina: String(pagina - 1) })}`}>← Anterior</Link> : null}
          <span>Página {pagina} de {paginas}</span>
          {pagina < paginas ? <Link className="btn btn-ghost" href={`${base}?${params({ pagina: String(pagina + 1) })}`}>Siguiente →</Link> : null}
        </nav>
      ) : null}
    </div>
  )
}
