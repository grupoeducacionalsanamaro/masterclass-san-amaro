// Integración con Jotform (PLAN.md §8 y §17). Solo se usa desde el servidor.
import { PERFILES, perfilDesdeSituacion, type PerfilId } from './perfiles'
import { fechaCL, horaCL } from './time'

export const FUTURA_INSTANCIA = 'Me registro para que puedan avisarme en una futura instancia'

/* ---------- Etiquetas de las opciones de la lista ---------- */

export interface MasterclassLite {
  id: string
  titulo: string
  fecha_hora: string
  publico?: string[]
}

/** "Título · dd-MM-yyyy" (se agrega la hora si dos masterclass coinciden en título y día). */
export function etiquetasMasterclass(lista: MasterclassLite[]): Map<string, string> {
  // "|" separa las opciones en la API de Jotform: se reemplaza en el título.
  const base = lista.map((m) => ({ m, label: `${m.titulo.replace(/\|/g, '/')} · ${fechaCL(m.fecha_hora)}` }))
  const conteo = new Map<string, number>()
  base.forEach((b) => conteo.set(b.label, (conteo.get(b.label) ?? 0) + 1))
  const out = new Map<string, string>()
  for (const b of base) {
    out.set(b.m.id, (conteo.get(b.label) ?? 0) > 1 ? `${b.label} ${horaCL(b.m.fecha_hora)}` : b.label)
  }
  return out
}

/** Opciones de la lista de un perfil: solo las masterclass de ese perfil + la opción fija. */
export function opcionesPorPerfil(perfil: PerfilId, lista: MasterclassLite[]): string[] {
  const etiquetas = etiquetasMasterclass(lista)
  const delPerfil = lista
    .filter((m) => (m.publico ?? []).includes(perfil))
    .sort((a, b) => a.fecha_hora.localeCompare(b.fecha_hora))
    .map((m) => etiquetas.get(m.id)!)
  return [...delPerfil, FUTURA_INSTANCIA]
}

/** Nombre del campo de Jotform para cada perfil */
export const campoLista = (perfil: PerfilId) => `masterclass_${perfil}`

/* ---------- Parseo de un envío ---------- */

interface JfAnswer {
  name?: string
  text?: string
  type?: string
  answer?: unknown
  prettyFormat?: string
}

export interface EnvioParseado {
  nombre: string
  email: string
  whatsapp: string
  situacion: string
  perfil: PerfilId
  residencia: string
  region: string
  ciudad: string
  masterclassId: string
  masterclassSlug: string
  masterclassEtiqueta: string
  instituto: string
  utm: { utm_source: string; utm_medium: string; utm_campaign: string; utm_content: string }
  respuestas: Record<string, string>
}

function texto(a: JfAnswer | undefined): string {
  if (!a) return ''
  if (typeof a.prettyFormat === 'string' && a.prettyFormat.trim()) return a.prettyFormat.trim()
  const r = a.answer
  if (typeof r === 'string') return r.trim()
  if (Array.isArray(r)) return r.join(', ')
  if (r && typeof r === 'object') {
    const o = r as Record<string, unknown>
    if (typeof o.full === 'string') return o.full.trim()
    return Object.values(o).filter((v) => typeof v === 'string' && v).join(' ').trim()
  }
  return ''
}

export function parseSubmission(answers: Record<string, JfAnswer>): EnvioParseado {
  // Los títulos de sección (control_head) llevan texto como "Situación profesional y autorización"
  // pero nunca una respuesta: se excluyen para no confundirlos con la pregunta real.
  const lista = Object.values(answers ?? {}).filter((a) => a.type !== 'control_head' && a.type !== 'control_button')
  const porNombre = (n: string) => lista.find((a) => a.name === n)
  const porTipo = (t: string) => lista.find((a) => a.type === t)
  const porTexto = (re: RegExp) => lista.find((a) => a.text && re.test(a.text))

  const situacion = texto(porTexto(/situaci[oó]n profesional/i))
  const perfil = perfilDesdeSituacion(situacion)
  const respuestas: Record<string, string> = {}
  for (const a of lista) {
    if (!a.text || a.type === 'control_head' || a.type === 'control_button' || a.type === 'control_captcha') continue
    const v = texto(a)
    if (v) respuestas[a.text] = v
  }

  // La lista que corresponde al perfil (las demás vienen vacías por las condiciones)
  let etiqueta = texto(porNombre(campoLista(perfil)))
  if (!etiqueta) {
    for (const p of PERFILES) {
      const v = texto(porNombre(campoLista(p.id)))
      if (v) {
        etiqueta = v
        break
      }
    }
  }

  return {
    nombre: texto(porTipo('control_fullname')),
    email: texto(porTipo('control_email')).toLowerCase(),
    whatsapp: texto(porTipo('control_phone')),
    situacion,
    perfil,
    residencia: texto(porTexto(/d[oó]nde resides/i)),
    region: texto(porTexto(/regi[oó]n/i)),
    ciudad: texto(porTexto(/ciudad/i)),
    masterclassId: texto(porNombre('masterclass_id')),
    masterclassSlug: texto(porNombre('masterclass_slug')),
    masterclassEtiqueta: etiqueta,
    instituto: texto(porNombre('instituto')),
    utm: {
      utm_source: texto(porNombre('utm_source')),
      utm_medium: texto(porNombre('utm_medium')),
      utm_campaign: texto(porNombre('utm_campaign')),
      utm_content: texto(porNombre('utm_content')),
    },
    respuestas,
  }
}

/** Resuelve a qué masterclass se refiere el envío. null = "avisarme en el futuro". */
export function resolverMasterclass(
  e: Pick<EnvioParseado, 'masterclassId' | 'masterclassSlug' | 'masterclassEtiqueta'>,
  candidatas: MasterclassLite[] & { slug?: string }[],
): { id: string | null; motivo: 'id' | 'slug' | 'etiqueta' | 'futura' | 'desconocida' } {
  const lista = candidatas as (MasterclassLite & { slug?: string })[]
  if (e.masterclassId && lista.some((m) => m.id === e.masterclassId)) return { id: e.masterclassId, motivo: 'id' }
  if (e.masterclassSlug) {
    const m = lista.find((x) => x.slug === e.masterclassSlug)
    if (m) return { id: m.id, motivo: 'slug' }
  }
  if (e.masterclassEtiqueta) {
    if (e.masterclassEtiqueta === FUTURA_INSTANCIA) return { id: null, motivo: 'futura' }
    const etiquetas = etiquetasMasterclass(lista)
    const m = lista.find((x) => etiquetas.get(x.id) === e.masterclassEtiqueta)
    if (m) return { id: m.id, motivo: 'etiqueta' }
  }
  return { id: null, motivo: 'desconocida' }
}

/* ---------- API de Jotform ---------- */

function api(path: string, init?: RequestInit) {
  const base = process.env.JOTFORM_API_BASE ?? 'https://api.jotform.com'
  const key = process.env.JOTFORM_API_KEY
  if (!key) throw new Error('Falta JOTFORM_API_KEY')
  return fetch(`${base}${path}`, { ...init, headers: { APIKEY: key, ...(init?.headers ?? {}) }, cache: 'no-store' })
}

/** Confirma el envío consultando a Jotform (no se confía solo en el cuerpo del webhook). */
export async function fetchSubmission(id: string): Promise<{ formId: string; answers: Record<string, JfAnswer> } | null> {
  const r = await api(`/submission/${encodeURIComponent(id)}`)
  if (!r.ok) return null
  const j = (await r.json()) as { content?: { form_id?: string; answers?: Record<string, JfAnswer> } }
  if (!j.content?.answers) return null
  return { formId: String(j.content.form_id ?? ''), answers: j.content.answers }
}

/** Reescribe las opciones de las 6 listas (§17). Devuelve el resumen o lanza error. */
export async function syncListas(lista: MasterclassLite[]): Promise<Record<string, number>> {
  const formId = process.env.JOTFORM_FORM_ID
  if (!formId) throw new Error('Falta JOTFORM_FORM_ID')
  const r = await api(`/form/${formId}/questions`)
  if (!r.ok) throw new Error(`Jotform respondió ${r.status} al leer las preguntas`)
  const j = (await r.json()) as { content?: Record<string, { qid: string; name: string }> }
  const preguntas = Object.values(j.content ?? {})
  const resumen: Record<string, number> = {}
  for (const p of PERFILES) {
    const q = preguntas.find((x) => x.name === campoLista(p.id))
    if (!q) throw new Error(`No existe el campo ${campoLista(p.id)} en el formulario de Jotform`)
    const opciones = opcionesPorPerfil(p.id, lista)
    const body = new URLSearchParams({ 'question[options]': opciones.join('|') })
    const u = await api(`/form/${formId}/question/${q.qid}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    })
    if (!u.ok) throw new Error(`Jotform respondió ${u.status} al actualizar ${campoLista(p.id)}`)
    resumen[p.id] = opciones.length - 1
  }
  return resumen
}
