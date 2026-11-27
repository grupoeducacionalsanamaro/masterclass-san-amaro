// Variables de entorno. Las claves de servidor nunca se importan desde componentes de cliente.
export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '')

export function required(name: string): string {
  const v = process.env[name]
  if (!v) throw new Error(`Falta la variable de entorno ${name}`)
  return v
}

export const adminAlertEmails = (): string[] =>
  (process.env.ADMIN_ALERT_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim())
    .filter(Boolean)

/**
 * Copia oculta (BCC) de los correos de confirmación a los administradores (ADMIN_ALERT_EMAILS).
 * Solo para la confirmación; se excluye al propio destinatario para no duplicarle el correo.
 */
export function copiaOcultaConfirmacion(tipo: string, destinatario: string): string[] | undefined {
  if (tipo !== 'confirmacion') return undefined
  const copia = adminAlertEmails().filter((e) => e.toLowerCase() !== destinatario.toLowerCase())
  return copia.length ? copia : undefined
}

export function imagenUrl(path: string | null | undefined): string | null {
  if (!path) return null
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!base) return null
  return `${base}/storage/v1/object/public/masterclass-imagenes/${path}`
}
