// Detección de correos mal escritos. Funciones puras (se usan en el navegador y en el servidor).

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Proveedores conocidos: errores típicos de escritura de su nombre y terminaciones válidas. */
const PROVEEDORES: Record<string, { errores: string[]; tld: string[] }> = {
  gmail: { errores: ['gmial', 'gmai', 'gmal', 'gnail', 'gamil', 'gamail', 'gmaill', 'gmaol', 'gmeil', 'gmil', 'gemail', 'gmaii', 'gimail', 'gmaail', 'gmmail', 'gmail1', 'gmailc'], tld: ['com'] },
  hotmail: { errores: ['hotmial', 'hotmal', 'hotmai', 'hotmaill', 'hotnail', 'hotmil', 'hotmeil', 'homail', 'hotamail', 'hotmaail', 'hoitmail', 'hptmail'], tld: ['com', 'cl', 'es'] },
  outlook: { errores: ['outlok', 'outlock', 'outloo', 'outllok', 'otlook', 'outlookk', 'outluok'], tld: ['com', 'cl', 'es'] },
  yahoo: { errores: ['yaho', 'yahooo', 'yahho', 'yhoo', 'yahou', 'yahol', 'yajoo'], tld: ['com', 'es', 'cl', 'com.ar', 'com.mx'] },
  icloud: { errores: ['iclod', 'icloude', 'iclould', 'icoud', 'iclud'], tld: ['com'] },
  live: { errores: ['live'], tld: ['com', 'cl'] },
}
const MAL_TLD = ['con', 'cm', 'vom', 'comm', 'cpm', 'xom', 'om', 'coom', 'ocm', 'cim', 'clm', 'co', 'cob', 'comn', 'c0m']
/** Dominios institucionales frecuentes con su error habitual. */
const INSTITUCIONALES: Record<string, string> = { 'udd.co': 'udd.cl', 'uc.co': 'uc.cl', 'uchile.co': 'uchile.cl', 'ug.uchile.co': 'ug.uchile.cl', 'sanamaro.co': 'sanamaro.cl' }

/** Si el correo parece mal escrito, devuelve la versión corregida; si se ve bien (o no sabemos), null. */
export function sugerirCorreo(correo: string): string | null {
  const e = correo.trim().toLowerCase()
  if (!EMAIL_RE.test(e)) return null
  const [usuario, dominio] = e.split('@')
  if (INSTITUCIONALES[dominio]) return `${usuario}@${INSTITUCIONALES[dominio]}`
  const partes = dominio.split('.')
  const label = partes[0]
  const tld = partes.slice(1).join('.')
  for (const [prov, cfg] of Object.entries(PROVEEDORES)) {
    const errorEnNombre = label !== prov && cfg.errores.includes(label)
    if (label === prov || errorEnNombre) {
      if (cfg.tld.includes(tld) && !errorEnNombre) return null
      if (errorEnNombre && cfg.tld.includes(tld)) return `${usuario}@${prov}.${tld}`
      if (MAL_TLD.includes(tld) || errorEnNombre || tld === '') return `${usuario}@${prov}.${cfg.tld[0]}`
    }
  }
  // Terminación mal escrita en cualquier dominio («.con», «.vom»…); «.co» y «.cm» sí existen, no se tocan
  if (['con', 'vom', 'xom', 'comm', 'cpm', 'coom', 'ocm', 'cim', 'c0m'].includes(tld)) return `${usuario}@${[...partes.slice(0, -1), 'com'].join('.')}`
  if (['cll', 'clm'].includes(tld)) return `${usuario}@${[...partes.slice(0, -1), 'cl'].join('.')}`
  return null
}

/** Texto limpio: minúsculas, sin espacios ni el prefijo «e:» que a veces trae Meta. */
export function limpiarCorreo(v: string): string | null {
  const e = v.trim().toLowerCase().replace(/^e:/, '')
  return EMAIL_RE.test(e) ? e : null
}

export function esFormatoValido(v: string): boolean {
  return EMAIL_RE.test(v.trim())
}
