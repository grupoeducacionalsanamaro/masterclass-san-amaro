import { BarChart3, Download, Megaphone, UserCheck, Users } from 'lucide-react'
import { Encabezado } from '@/components/admin/ui'
import { createClient } from '@/lib/supabase/server'
import { aplicarFiltros, leerFiltros, pct, resumir, type FilaConteo, type Grupo } from '@/lib/indicadores'
import { etiquetaMes } from '@/lib/leads'
import { fechaHoraCL } from '@/lib/time'
import { guardarCierre } from './actions'

export const dynamic = 'force-dynamic'

function Barra({ ins, led, max }: { ins: number; led: number; max: number }) {
  return (
    <div className="ind-barra" role="img" aria-label={`${ins} inscritos y ${led} leads`}>
      <span className="ins" style={{ width: `${pct(ins, max)}%` }} />
      <span className="led" style={{ width: `${pct(led, max)}%` }} />
    </div>
  )
}

function TablaGrupos({ titulo, enfasis, grupos, columna, vacio }: { titulo: string; enfasis: string; grupos: Grupo[]; columna: string; vacio: string }) {
  const max = Math.max(1, ...grupos.map((g) => g.inscritos + g.leads))
  return (
    <section className="card" style={{ padding: 'clamp(16px,2vw,26px)', display: 'grid', gap: 12, alignContent: 'start' }}>
      <h2>
        {titulo} <em>{enfasis}</em>
      </h2>
      <div style={{ overflowX: 'auto' }}>
        <table>
          <thead>
            <tr>
              <th>{columna}</th>
              <th className="num">Inscritos</th>
              <th className="num">Leads</th>
              <th className="num">Total</th>
              <th aria-hidden />
            </tr>
          </thead>
          <tbody>
            {grupos.length === 0 ? (
              <tr>
                <td colSpan={5}>
                  <div className="vacio">
                    <strong>{vacio}</strong>
                  </div>
                </td>
              </tr>
            ) : (
              grupos.map((g) => (
                <tr key={g.clave}>
                  <td>
                    {g.etiqueta}
                    {g.extra ? <div className="muted" style={{ fontSize: 13 }}>{g.extra}</div> : null}
                  </td>
                  <td className="num">{g.inscritos}</td>
                  <td className="num">{g.leads}</td>
                  <td className="num">
                    <b>{g.inscritos + g.leads}</b>
                  </td>
                  <td style={{ width: 120 }}>
                    <Barra ins={g.inscritos} led={g.leads} max={max} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export default async function Indicadores({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams
  const f = leerFiltros(sp)
  const supabase = await createClient()
  // Leads importados que después se inscribieron a una masterclass (misma dirección de correo)
  let convertidos = supabase.from('captacion').select('id', { count: 'exact', head: true }).eq('tipo', 'lead').eq('ya_inscrito', true).gte('mes', `${f.desde}-01`).lte('mes', `${f.hasta}-01`)
  if (f.instituto) convertidos = convertidos.eq('instituto_id', f.instituto)
  if (f.fuente) convertidos = convertidos.eq('fuente', f.fuente)
  const [{ data, error }, { data: cierres }, { count: leadsInscritos }] = await Promise.all([
    supabase.rpc('indicadores', { p_desde: `${f.desde}-01`, p_hasta: `${f.hasta}-01` }),
    supabase.from('cierres_mensuales').select('mes, inscritos, leads, created_at').gte('mes', `${f.desde}-01`).lte('mes', `${f.hasta}-01`),
    convertidos,
  ])
  const todas = ((data ?? []) as FilaConteo[]).map((r) => ({ ...r, n: Number(r.n) }))
  const filas = aplicarFiltros(todas, f)
  const r = resumir(filas, f)

  // Opciones de los filtros: lo que existe en el rango, sin aplicar los filtros
  const institutos = [...new Map(todas.filter((x) => x.instituto_id).map((x) => [x.instituto_id!, x.instituto_nombre ?? ''])).entries()]
  const fuentes = [...new Set(todas.map((x) => x.fuente))].sort()
  const cierrePorMes = new Map((cierres ?? []).map((c) => [(c.mes as string).slice(0, 7), c]))
  const maxMes = Math.max(1, ...r.meses.map((m) => m.inscritos + m.leads))
  const qs = new URLSearchParams({ desde: f.desde, hasta: f.hasta, ...(f.instituto ? { instituto: f.instituto } : {}), ...(f.fuente ? { fuente: f.fuente } : {}) }).toString()

  return (
    <>
      <Encabezado
        titulo="Indicadores de"
        enfasis="captación"
        sub="Inscritos a las masterclass y leads importados, por mes, masterclass, línea de negocio (instituto) y fuente. Sirve para medir y respaldar los resultados de Marketing."
      >
        <a href={`/admin/indicadores/exportar?tipo=base&${qs}`} className="btn btn-primary">
          <Download size={17} /> Exportar base completa
        </a>
      </Encabezado>

      <form method="get" className="card ind-filtros" style={{ padding: 'clamp(14px,1.8vw,22px)' }}>
        <div>
          <label className="label" htmlFor="i-desde">
            Desde
          </label>
          <input id="i-desde" type="month" name="desde" defaultValue={f.desde} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="i-hasta">
            Hasta
          </label>
          <input id="i-hasta" type="month" name="hasta" defaultValue={f.hasta} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="i-inst">
            Línea de negocio
          </label>
          <select id="i-inst" name="instituto" defaultValue={f.instituto ?? ''} className="input">
            <option value="">Todas</option>
            {institutos.map(([id, nombre]) => (
              <option key={id} value={id}>
                {nombre}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="i-fuente">
            Fuente
          </label>
          <select id="i-fuente" name="fuente" defaultValue={f.fuente ?? ''} className="input">
            <option value="">Todas</option>
            {fuentes.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </div>
        <button className="btn btn-primary">Aplicar</button>
      </form>

      {error ? (
        <p className="aviso err" role="alert">
          No se pudieron cargar los indicadores: {error.message}
        </p>
      ) : null}

      <div className="kpis">
        {[
          { l: 'Inscritos', v: r.total.inscritos, i: UserCheck },
          { l: 'Leads importados', v: r.total.leads, i: Megaphone },
          { l: 'Total captados', v: r.total.inscritos + r.total.leads, i: Users },
          { l: 'Leads ya inscritos', v: leadsInscritos ?? 0, i: BarChart3 },
        ].map((k) => (
          <div key={k.l} className="card kpi">
            <span className="ico">
              <k.i size={19} />
            </span>
            <span className="l">{k.l}</span>
            <span className="v">{k.v}</span>
          </div>
        ))}
      </div>

      <section className="card" style={{ padding: 'clamp(16px,2vw,26px)', display: 'grid', gap: 14 }}>
        <h2>
          Captación <em>por mes</em>
        </h2>
        <div className="ind-leyenda">
          <span>
            <i style={{ background: 'var(--ink)' }} />
            Inscritos
          </span>
          <span>
            <i style={{ background: 'var(--line-strong)' }} />
            Leads importados
          </span>
        </div>
        <div className="ind-grafico" role="img" aria-label="Captación por mes: inscritos y leads">
          {r.meses.map((m) => {
            const alto = (m.inscritos + m.leads) / maxMes
            return (
              <div key={m.mes} className="ind-col">
                <span className="num">{m.inscritos + m.leads}</span>
                <div className="ind-pila" style={{ height: `${Math.max(alto * 170, m.inscritos + m.leads > 0 ? 6 : 2)}px` }}>
                  <span className="ins" style={{ height: `${pct(m.inscritos, m.inscritos + m.leads)}%` }} />
                  <span className="led" style={{ height: `${pct(m.leads, m.inscritos + m.leads)}%` }} />
                </div>
                <span className="mes">{etiquetaMes(m.mes)}</span>
              </div>
            )
          })}
        </div>
      </section>

      <section className="card" style={{ padding: 'clamp(16px,2vw,26px)', display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <h2>
            Registro <em>mensual</em>
          </h2>
          <a href={`/admin/indicadores/exportar?tipo=mensual&${qs}`} className="btn chico">
            <Download size={15} /> Exportar registro (CSV)
          </a>
        </div>
        <p className="muted">
          Consolidado vivo por mes. Con «Guardar cierre» queda una foto del mes como respaldo; si después cambian los datos, se avisa y puedes volver a guardarla.
        </p>
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>Mes</th>
                <th className="num">Inscritos</th>
                <th className="num">Leads</th>
                <th className="num">Total</th>
                <th>Respaldo</th>
              </tr>
            </thead>
            <tbody>
              {[...r.meses].reverse().map((m) => {
                const c = cierrePorMes.get(m.mes)
                const cambio = c && (c.inscritos !== m.inscritos || c.leads !== m.leads) && !f.instituto && !f.fuente
                return (
                  <tr key={m.mes}>
                    <td>
                      <b>{etiquetaMes(m.mes)}</b>
                    </td>
                    <td className="num">{m.inscritos}</td>
                    <td className="num">{m.leads}</td>
                    <td className="num">
                      <b>{m.inscritos + m.leads}</b>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        {c ? (
                          <span className={`pill ${cambio ? 'p-warn' : 'p-ok'}`}>
                            <span className="dot" />
                            {cambio ? 'Cambió desde el cierre' : 'Guardado'} · {fechaHoraCL(c.created_at as string)}
                          </span>
                        ) : (
                          <span className="pill">Sin respaldo</span>
                        )}
                        <form action={guardarCierre}>
                          <input type="hidden" name="mes" value={m.mes} />
                          <button className="btn chico">{c ? 'Actualizar cierre' : 'Guardar cierre'}</button>
                        </form>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {f.instituto || f.fuente ? <p className="muted">Las cifras de esta tabla respetan los filtros; el cierre guardado siempre es del mes completo, sin filtros.</p> : null}
      </section>

      <div className="ind-grid">
        <TablaGrupos titulo="Por línea de" enfasis="negocio" grupos={r.porInstituto} columna="Instituto" vacio="Sin datos en el rango" />
        <TablaGrupos titulo="Por fuente de" enfasis="captación" grupos={r.porFuente} columna="Fuente" vacio="Sin datos en el rango" />
      </div>
      <TablaGrupos titulo="Por" enfasis="masterclass" grupos={r.porMasterclass} columna="Masterclass" vacio="Sin datos en el rango" />
    </>
  )
}
