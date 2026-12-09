import Link from 'next/link'
import { requireEditor } from '@/lib/auth'
import { MasterclassForm } from '@/components/admin/MasterclassForm'
import { createClient } from '@/lib/supabase/server'
import { PERFIL_IDS } from '@/lib/perfiles'

export default async function Nueva() {
  await requireEditor()
  const supabase = await createClient()
  const { data: institutos } = await supabase.from('institutos').select('id, nombre').eq('activo', true).order('orden')
  return (
    <div className="space-y-5">
      <Link href="/admin/masterclasses" className="text-sm text-muted hover:underline">← Masterclass</Link>
      <h1 className="text-2xl font-bold text-navy">Nueva masterclass</h1>
      <div className="card p-6">
        <MasterclassForm
          institutos={institutos ?? []}
          valores={{ instituto_id: '', titulo: '', slug: '', docente: '', descripcion: '', temario: '', fecha_hora: '', duracion_min: 60, cupos: 100, estado: 'borrador', publico: [...PERFIL_IDS] }}
        />
      </div>
    </div>
  )
}
