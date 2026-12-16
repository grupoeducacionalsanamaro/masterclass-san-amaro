import 'server-only'
import { promises as dns } from 'node:dns'
import { esFormatoValido, sugerirCorreo } from '@/lib/correo'

const cache = new Map<string, boolean>()

/** ¿El dominio puede recibir correo? Si el DNS no responde a tiempo, se asume que sí (no bloquear por una falla ajena). */
export async function dominioRecibeCorreo(dominio: string): Promise<boolean> {
  const d = dominio.toLowerCase()
  const previo = cache.get(d)
  if (previo !== undefined) return previo
  const consulta = async (): Promise<boolean> => {
    try {
      const mx = await dns.resolveMx(d)
      if (mx.length) return true
    } catch (e) {
      const c = (e as NodeJS.ErrnoException).code
      if (c !== 'ENOTFOUND' && c !== 'ENODATA') return true
    }
    try {
      return (await dns.resolve4(d)).length > 0
    } catch (e) {
      const c = (e as NodeJS.ErrnoException).code
      return c !== 'ENOTFOUND' && c !== 'ENODATA'
    }
  }
  const ok = await Promise.race([consulta(), new Promise<boolean>((r) => setTimeout(() => r(true), 3000))])
  cache.set(d, ok)
  return ok
}

export type ResultadoCorreo = { ok: true; correo: string } | { ok: false; mensaje: string; sugerencia?: string }

/** Validación completa para el registro: formato, errores de tipeo conocidos y dominio que realmente recibe correo. */
export async function validarCorreo(correo: string): Promise<ResultadoCorreo> {
  const e = correo.trim().toLowerCase()
  if (!esFormatoValido(e)) return { ok: false, mensaje: 'El correo no es válido. Revisa que esté bien escrito, por ejemplo nombre@gmail.com' }
  const sug = sugerirCorreo(e)
  if (sug) return { ok: false, mensaje: `Parece que el correo está mal escrito. ¿Quisiste decir ${sug}?`, sugerencia: sug }
  if (!(await dominioRecibeCorreo(e.split('@')[1]))) return { ok: false, mensaje: 'Ese correo no existe o no puede recibir mensajes. Revisa que esté bien escrito.' }
  return { ok: true, correo: e }
}
