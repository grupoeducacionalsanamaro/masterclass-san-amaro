// Crea (o reactiva) los usuarios administradores en Supabase Auth y en la tabla admin_users.
// Uso:  node --env-file=.env.local scripts/seed-admins.mjs
// Requiere NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY y SEED_ADMINS="Nombre Apellido:correo,Nombre Apellido:correo".
// Opcional: SEED_ROL=comercial crea usuarios de solo lectura (descargan Leads); por defecto 'admin'.
// Opcional: SEED_ADMIN_PASSWORD fija la misma contraseña para todos (se actualiza si el usuario ya existe).
// Los correos y la contraseña viven solo en .env.local: no se guardan en el repositorio.
import { createClient } from '@supabase/supabase-js'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
const password = process.env.SEED_ADMIN_PASSWORD || undefined
const rol = process.env.SEED_ROL === 'comercial' ? 'comercial' : 'admin'
const lista = (process.env.SEED_ADMINS ?? '').split(',').map((s) => s.trim()).filter(Boolean)
if (!url || !key || !lista.length) {
  console.error('Faltan NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY o SEED_ADMINS.')
  process.exit(1)
}
const db = createClient(url, key, { auth: { persistSession: false } })

for (const item of lista) {
  const i = item.lastIndexOf(':')
  const nombre = item.slice(0, i).trim()
  const email = item.slice(i + 1).trim().toLowerCase()
  if (!nombre || !email.includes('@')) { console.error(`Entrada inválida: ${item}`); continue }

  let userId
  const { data: creado, error } = await db.auth.admin.createUser({ email, email_confirm: true, ...(password ? { password } : {}) })
  if (error) {
    // Ya existe: se busca para reutilizarlo
    const { data: page } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 })
    userId = page?.users.find((u) => u.email?.toLowerCase() === email)?.id
    if (!userId) { console.error(`No se pudo crear ${email}: ${error.message}`); continue }
    if (password) await db.auth.admin.updateUserById(userId, { password, email_confirm: true })
  } else {
    userId = creado.user.id
  }
  const { error: e2 } = await db.from('admin_users').upsert({ id: userId, nombre, email, activo: true, rol })
  console.log(e2 ? `Error con ${email}: ${e2.message}` : `OK: ${nombre} <${email}>`)
}
