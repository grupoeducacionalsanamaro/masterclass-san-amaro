import { PlantillaEditor } from '@/components/admin/PlantillaEditor'
import { createClient } from '@/lib/supabase/server'

const INFO: Record<string, { titulo: string; descripcion: string; orden: number }> = {
  confirmacion: { titulo: 'Confirmación de inscripción', descripcion: 'Automática al inscribirse. Nunca lleva el enlace de Zoom.', orden: 1 },
  recordatorio: { titulo: 'Recordatorio', descripcion: 'Manual o automático. Lleva el enlace solo si ya está cargado.', orden: 2 },
  enlace_acceso: { titulo: 'Enlace de acceso', descripcion: 'Manual o automático. Requiere el enlace de Zoom.', orden: 3 },
  personalizado: { titulo: 'Mensaje personalizado', descripcion: 'Texto libre para escribirle a los inscritos de una masterclass. Se envía a mano desde cada masterclass y allí puedes ajustarlo.', orden: 3.5 },
  cambio_fecha: { titulo: 'Cambio de fecha', descripcion: 'Aviso a inscritos cuando se mueve la fecha u hora.', orden: 4 },
  sin_cupo: { titulo: 'Sin cupo', descripcion: 'Cuando alguien se inscribe y ya no quedan cupos.', orden: 5 },
  cancelacion: { titulo: 'Cupo cancelado', descripcion: 'Al cancelar el cupo.', orden: 6 },
  alerta_admin: { titulo: 'Alerta a administradores', descripcion: 'Cuando un envío automático queda bloqueado por falta de enlace.', orden: 7 },
}

export default async function Plantillas() {
  const supabase = await createClient()
  const { data } = await supabase.from('plantillas_correo').select('tipo, asunto, cuerpo')
  const filas = (data ?? []).sort((a, b) => (INFO[a.tipo]?.orden ?? 99) - (INFO[b.tipo]?.orden ?? 99))
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-navy">Plantillas de correo</h1>
      <p className="text-sm text-muted">Las horas siempre se muestran en horario de Chile. Todos los correos (salvo la alerta) incluyen el enlace para cancelar el cupo.</p>
      {filas.map((p) => (
        <PlantillaEditor key={p.tipo} tipo={p.tipo} titulo={INFO[p.tipo]?.titulo ?? p.tipo} descripcion={INFO[p.tipo]?.descripcion ?? ''} asunto={p.asunto} cuerpo={p.cuerpo} />
      ))}
    </div>
  )
}
