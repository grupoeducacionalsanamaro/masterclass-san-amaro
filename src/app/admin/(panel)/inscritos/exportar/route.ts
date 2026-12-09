import { getAdmin } from '@/lib/auth'
import { audit } from '@/lib/audit'
import { createClient } from '@/lib/supabase/server'
import { consultaInscritos, filtrosDesdeParams } from '@/lib/inscritos-query'
import { nombrePerfil } from '@/lib/perfiles'
import { fechaHoraCL } from '@/lib/time'
import { todasLasFilas } from '@/lib/paginar'

export const dynamic = 'force-dynamic'

function celda(v: unknown): string {
  let s = v === null || v === undefined ? '' : String(v)
  // Evita inyección de fórmulas al abrir el CSV en Excel
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return `"${s.replace(/"/g, '""')}"`
}

/** Exporta a CSV respetando los filtros y deja registro en el audit_log (§9.3). */
export async function GET(req: Request) {
  const admin = await getAdmin()
  if (!admin) return new Response('No autorizado', { status: 401 })
  const sp = Object.fromEntries(new URL(req.url).searchParams)
  const filtros = filtrosDesdeParams(sp)
  const supabase = await createClient()
  // La API entrega máx. 1000 filas por consulta: se pide por tramos para no cortar la exportación
  const { data, error } = await todasLasFilas((d, h) => consultaInscritos(supabase, filtros, false).range(d, h))
  if (error) return new Response(error, { status: 500 })

  const cab = ['Nombre', 'Correo', 'WhatsApp', 'Profesión', 'Perfil', 'Masterclass', 'Instituto', 'Fecha de registro', 'Estado', 'Asistió', 'Último correo', 'Recibió recordatorio', 'Recibió enlace']
  const filas = (data ?? []).map((r) => {
    const x = r as Record<string, unknown>
    return [
      x.nombre, x.email, x.whatsapp, x.profesion, nombrePerfil(x.perfil as string), x.masterclass_titulo, x.instituto_nombre,
      fechaHoraCL(x.created_at as string), x.estado, x.asistio === true ? 'Sí' : x.asistio === false ? 'No' : '',
      x.ultimo_envio ? fechaHoraCL(x.ultimo_envio as string) : '', x.recibio_recordatorio ? 'Sí' : 'No', x.recibio_enlace ? 'Sí' : 'No',
    ].map(celda).join(',')
  })
  await audit({ userId: admin.id, accion: 'exportar_csv', entidad: 'inscripcion', despues: { filtros, filas: filas.length } })

  const csv = '﻿' + [cab.map(celda).join(','), ...filas].join('\r\n')
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="inscritos-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  })
}
