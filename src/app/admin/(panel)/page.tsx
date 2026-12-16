import Link from 'next/link'
import { ArrowRight, BellRing, CalendarDays, Mail, Plus, TriangleAlert, Users } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { requireAdmin } from '@/lib/auth'
import { fechaHoraCL } from '@/lib/time'
import { EstadoPill, Encabezado } from '@/components/admin/ui'

interface Fila {
  id: string
  titulo: string
  fecha_hora: string
  cupos: number
  estado: string
  instituto: { nombre: string } | { nombre: string }[] | null
  acceso: { zoom_url: string | null } | { zoom_url: string | null }[] | null
  ocupadas: { count: number }[] | null
}

export default async function Dashboard() {
  const admin = await requireAdmin()
  const supabase = await createClient()
  const ahora = new Date().toISOString()
  // Las tres consultas no dependen entre sí: se lanzan juntas (un solo viaje de espera)
  const [{ data }, { count: totalInscritos }, { count: interesados }, { count: sinCupoCorreo }] = await Promise.all([
    supabase
      .from('masterclasses')
      .select('id, titulo, fecha_hora, cupos, estado, instituto:institutos(nombre), acceso:masterclass_acceso(zoom_url), ocupadas:inscripciones(count)')
      .eq('ocupadas.estado', 'confirmada') // filtra solo lo incrustado: cuenta confirmadas sin otra consulta
      .in('estado', ['publicada', 'borrador'])
      .gt('fecha_hora', ahora)
      .order('fecha_hora')
      .limit(20),
    supabase.from('inscripciones').select('id', { count: 'exact', head: true }).eq('estado', 'confirmada'),
    supabase.from('inscripciones').select('id', { count: 'exact', head: true }).eq('estado', 'interesado'),
    supabase.from('automatizaciones').select('id', { count: 'exact', head: true }).eq('estado', 'pendiente').not('reintentar_despues', 'is', null),
  ])
  const filas = (data ?? []) as unknown as Fila[]

  // eslint-disable-next-line react-hooks/purity -- página dinámica de servidor: se necesita la hora actual
  const en24h = Date.now() + 24 * 3600_000
  const tieneZoom = (f: Fila) => {
    const a = Array.isArray(f.acceso) ? f.acceso[0] : f.acceso
    return Boolean(a?.zoom_url?.trim())
  }
  const alertas = filas.filter((f) => f.estado === 'publicada' && !tieneZoom(f) && new Date(f.fecha_hora).getTime() < en24h)
  const primerNombre = admin.nombre.split(' ')[0]

  return (
    <>
      <Encabezado titulo="Hola," enfasis={primerNombre} sub="Este es el resumen de tus masterclass, inscritos y envíos pendientes.">
        <Link href="/admin/masterclasses/nueva" className="btn btn-primary grande">
          <Plus size={19} /> Nueva masterclass
        </Link>
      </Encabezado>

      {(sinCupoCorreo ?? 0) > 0 ? (
        <div className="aviso warn !block" role="alert">
          <p style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
            <TriangleAlert size={19} /> Se agotó el cupo diario de correos
          </p>
          <p style={{ margin: '8px 0 0' }}>
            Hay {sinCupoCorreo} envío(s) automático(s) en espera. El sistema los reanuda solo cuando se renueve el cupo y envía únicamente a quienes aún no lo recibieron.
            Para evitar esto, puedes cambiar de plan en Resend.
          </p>
        </div>
      ) : null}

      {alertas.length ? (
        <div className="aviso warn !block" role="alert">
          <p style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
            <TriangleAlert size={19} /> Falta el enlace de Zoom
          </p>
          <ul style={{ margin: '8px 0 0', paddingLeft: 26 }}>
            {alertas.map((a) => (
              <li key={a.id}>
                <Link href={`/admin/masterclasses/${a.id}?tab=zoom`} style={{ fontWeight: 600 }}>
                  {a.titulo}
                </Link>{' '}
                empieza en menos de 24 h ({fechaHoraCL(a.fecha_hora)}).
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="kpis">
        {[
          { l: 'Próximas masterclass', v: filas.length, i: CalendarDays },
          { l: 'Inscritos confirmados', v: totalInscritos ?? 0, i: Users },
          { l: 'Interesados en futuras fechas', v: interesados ?? 0, i: BellRing },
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

      <section className="card" style={{ padding: 'clamp(16px,2vw,26px)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 6 }}>
          <h2>
            Próximas <em>fechas</em>
          </h2>
          <Link href="/admin/masterclasses" className="btn chico">
            Ver todas <ArrowRight size={15} className="arrow" />
          </Link>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>Masterclass</th>
                <th>Fecha (Chile)</th>
                <th>Cupos</th>
                <th>Zoom</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {filas.length === 0 ? (
                <tr>
                  <td colSpan={5}>
                    <div className="vacio">
                      <strong>Aún no hay masterclass próximas</strong>
                      Crea la primera para que aparezca en la web pública.
                    </div>
                  </td>
                </tr>
              ) : (
                filas.map((f) => {
                  const oc = f.ocupadas?.[0]?.count ?? 0
                  return (
                    <tr key={f.id}>
                      <td>
                        <Link href={`/admin/masterclasses/${f.id}`} style={{ fontWeight: 600, textDecoration: 'none' }}>
                          {f.titulo}
                        </Link>
                        <div className="muted" style={{ fontSize: 13.5 }}>
                          {(Array.isArray(f.instituto) ? f.instituto[0] : f.instituto)?.nombre}
                        </div>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>{fechaHoraCL(f.fecha_hora)}</td>
                      <td>
                        <div className="cup">
                          <i>
                            <b style={{ width: `${Math.min(100, (oc / Math.max(f.cupos, 1)) * 100)}%` }} />
                          </i>
                          <span>
                            {oc}/{f.cupos}
                          </span>
                        </div>
                      </td>
                      <td>{tieneZoom(f) ? <span className="pill p-ok">Cargado</span> : <span className="pill p-warn">Falta</span>}</td>
                      <td>
                        <EstadoPill estado={f.estado} />
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <div className="atajos">
        {[
          { href: '/admin/inscritos', i: Users, t: 'Ver inscritos', d: 'Filtra, marca asistencia y exporta a CSV' },
          { href: '/admin/plantillas', i: Mail, t: 'Plantillas de correo', d: 'Edita los textos de confirmación y recordatorio' },
          { href: '/admin/masterclasses', i: CalendarDays, t: 'Todas las masterclass', d: 'Publica, duplica o archiva' },
        ].map((a) => (
          <Link key={a.href} href={a.href} className="atajo">
            <span className="ico">
              <a.i size={21} />
            </span>
            <span>
              <strong>{a.t}</strong>
              <span>{a.d}</span>
            </span>
          </Link>
        ))}
      </div>
    </>
  )
}
