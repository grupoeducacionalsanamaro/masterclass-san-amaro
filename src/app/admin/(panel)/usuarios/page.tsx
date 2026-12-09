import { createClient } from '@/lib/supabase/server'

export default async function Usuarios() {
  const supabase = await createClient()
  const { data } = await supabase.from('admin_users').select('id, nombre, email, activo, rol').order('nombre')
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-navy">Usuarios del panel</h1>
      <p className="text-sm text-muted">Rol «Administrador»: permisos completos. Rol «Comercial»: solo lectura, con descarga de las bases de Leads. No hay registro público: las altas se hacen con el script <code>scripts/seed-admins.mjs</code>.</p>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line text-left text-muted"><tr><th className="p-3">Nombre</th><th className="p-3">Correo</th><th className="p-3">Rol</th><th className="p-3">Estado</th></tr></thead>
          <tbody>
            {(data ?? []).map((u) => (
              <tr key={u.id} className="border-b border-line last:border-0">
                <td className="p-3 font-medium">{u.nombre}</td><td className="p-3">{u.email}</td><td className="p-3">{u.rol === 'comercial' ? 'Comercial (solo lectura)' : 'Administrador'}</td>
                <td className="p-3"><span className={`pill ${u.activo ? 'p-ok' : ''}`}>{u.activo ? 'Activo' : 'Inactivo'}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
