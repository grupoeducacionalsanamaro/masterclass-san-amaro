import Link from 'next/link'
import { requireEditor } from '@/lib/auth'
import { ArrowLeft } from 'lucide-react'
import { Encabezado } from '@/components/admin/ui'
import { ImportarLeads } from '@/components/admin/ImportarLeads'
import { createClient } from '@/lib/supabase/server'

export default async function ImportarPagina() {
  await requireEditor()
  const supabase = await createClient()
  const [{ data: institutos }, { data: masterclasses }] = await Promise.all([
    supabase.from('institutos').select('id, nombre').order('orden').order('nombre'),
    supabase.from('masterclasses').select('id, titulo, instituto_id, fecha_hora, estado').neq('estado', 'archivada').order('fecha_hora', { ascending: false }).limit(500),
  ])
  return (
    <>
      <Link href="/admin/leads" className="muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
        <ArrowLeft size={16} /> Leads
      </Link>
      <Encabezado titulo="Importar" enfasis="base de leads" sub="Sube la lista de personas que dejaron sus datos en un formulario (por ejemplo, de la publicidad paga en Meta) y asócialas al instituto o a la masterclass que les interesa." />
      <ImportarLeads institutos={institutos ?? []} masterclasses={masterclasses ?? []} />
    </>
  )
}
