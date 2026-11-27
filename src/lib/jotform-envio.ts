// Registro de cada inscripción del formulario propio en Jotform (queda como respaldo en la cuenta de San Amaro).
// Solo servidor. Si Jotform no responde, la inscripción igual se guarda en nuestra base.
import { campoLista } from './jotform'
import type { PerfilId } from './perfiles'

interface Pregunta {
  qid: string
  name: string
  text: string
  type: string
}

let cache: { at: number; preguntas: Pregunta[] } | null = null

async function preguntas(): Promise<Pregunta[]> {
  if (cache && Date.now() - cache.at < 10 * 60_000) return cache.preguntas
  const base = process.env.JOTFORM_API_BASE ?? 'https://api.jotform.com'
  const r = await fetch(`${base}/form/${process.env.JOTFORM_FORM_ID}/questions`, {
    headers: { APIKEY: process.env.JOTFORM_API_KEY ?? '' },
    signal: AbortSignal.timeout(6000),
    cache: 'no-store',
  })
  if (!r.ok) throw new Error(`Jotform ${r.status}`)
  const j = (await r.json()) as { content?: Record<string, Pregunta> }
  const lista = Object.values(j.content ?? {}).map((q) => ({ qid: String(q.qid), name: q.name, text: q.text ?? '', type: q.type }))
  cache = { at: Date.now(), preguntas: lista }
  return lista
}

export interface DatosEnvio {
  nombre: string
  apellidos: string
  email: string
  telefono: string
  residencia: string
  region: string
  ciudad: string
  situacion: string
  perfil: PerfilId
  etiquetaMasterclass: string
  masterclassId: string
  masterclassSlug: string
  instituto: string
  utm: { utm_source: string; utm_medium: string; utm_campaign: string; utm_content: string }
}

/** Crea el envío en Jotform y devuelve su ID, o null si no se pudo (nunca lanza). */
export async function crearEnvioJotform(d: DatosEnvio): Promise<string | null> {
  if (!process.env.JOTFORM_API_KEY || !process.env.JOTFORM_FORM_ID) return null
  try {
    const qs = await preguntas()
    const porTipo = (t: string) => qs.find((q) => q.type === t)
    const porNombre = (n: string) => qs.find((q) => q.name === n)
    const porTexto = (re: RegExp) => qs.find((q) => q.type !== 'control_head' && re.test(q.text))

    const body = new URLSearchParams()
    const poner = (q: Pregunta | undefined, valor: string, sufijo = '') => {
      if (q && valor) body.set(`submission[${q.qid}${sufijo}]`, valor)
    }
    const nombre = porTipo('control_fullname')
    poner(nombre, d.nombre, '_first')
    poner(nombre, d.apellidos, '_last')
    poner(porTipo('control_email'), d.email)
    poner(porTipo('control_phone'), d.telefono, '_full')
    poner(porTexto(/d[oó]nde resides/i), d.residencia)
    poner(porTexto(/regi[oó]n/i), d.region)
    poner(porTexto(/ciudad/i), d.ciudad)
    poner(porTexto(/situaci[oó]n profesional/i), d.situacion)
    poner(porNombre(campoLista(d.perfil)), d.etiquetaMasterclass)
    poner(porNombre('masterclass_id'), d.masterclassId)
    poner(porNombre('masterclass_slug'), d.masterclassSlug)
    poner(porNombre('instituto'), d.instituto)
    for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'] as const) poner(porNombre(k), d.utm[k])

    const base = process.env.JOTFORM_API_BASE ?? 'https://api.jotform.com'
    const r = await fetch(`${base}/form/${process.env.JOTFORM_FORM_ID}/submissions`, {
      method: 'POST',
      headers: { APIKEY: process.env.JOTFORM_API_KEY, 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      signal: AbortSignal.timeout(7000),
    })
    if (!r.ok) return null
    const j = (await r.json()) as { content?: { submissionID?: string } }
    return j.content?.submissionID ?? null
  } catch {
    return null
  }
}
