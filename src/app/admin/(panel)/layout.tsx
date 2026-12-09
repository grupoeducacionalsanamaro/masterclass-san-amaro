import type { Metadata } from 'next'
import { PanelShell } from '@/components/admin/PanelShell'
import { requireAdmin } from '@/lib/auth'
import { cerrarSesion } from '../login/actions'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: { absolute: 'Gestión de Masterclass Online' }, robots: { index: false, follow: false } }

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin()
  return (
    <PanelShell nombre={admin.nombre} salir={cerrarSesion}>
      {admin.rol !== 'admin' && (
        <p className="card" style={{ padding: '10px 16px', marginBottom: 14, fontSize: 14 }}>
          <b>Usuario de solo lectura.</b> Puedes ver toda la información y descargar e importar bases desde <b>Leads</b>; para hacer cambios, solicítalos a un administrador.
        </p>
      )}
      {children}
    </PanelShell>
  )
}
