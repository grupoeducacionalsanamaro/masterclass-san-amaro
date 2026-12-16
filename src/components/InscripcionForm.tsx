'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, ArrowRight, Calendar, Check, Clock, ShieldCheck } from 'lucide-react'
import { inscribirse } from '@/lib/actions/inscribirse'
import { FUTURA, REGIONES, type OpcionMasterclass } from '@/lib/formulario'
import { PERFILES, perfilDesdeSituacion } from '@/lib/perfiles'
import { sugerirCorreo } from '@/lib/correo'

type Valores = {
  nombre: string
  apellidos: string
  email: string
  telefono: string
  residencia: '' | 'Chile' | 'Extranjero'
  region: string
  ciudad: string
  situacion: string
  otro: string
  masterclass: string
  consentimiento: boolean
}

const VACIO: Valores = {
  nombre: '',
  apellidos: '',
  email: '',
  telefono: '',
  residencia: '',
  region: '',
  ciudad: '',
  situacion: '',
  otro: '',
  masterclass: '',
  consentimiento: false,
}

const PASOS = ['Tus datos', 'Tu perfil', 'Confirmar']
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

function validarPaso(paso: number, v: Valores): Record<string, string> {
  const e: Record<string, string> = {}
  if (paso === 0) {
    if (v.nombre.trim().length < 2) e.nombre = 'Escribe tu nombre'
    if (v.apellidos.trim().length < 2) e.apellidos = 'Escribe tus apellidos'
    if (!EMAIL_RE.test(v.email.trim())) e.email = 'El correo no es válido. Revisa que esté bien escrito.'
    else {
      const sug = sugerirCorreo(v.email)
      if (sug) e.email = `Parece que el correo está mal escrito. ¿Quisiste decir ${sug}?`
    }
    if (!/^\+?[\d\s().-]{8,20}$/.test(v.telefono.trim())) e.telefono = 'Escribe un teléfono válido, por ejemplo +56 9 1234 5678'
  }
  if (paso === 1) {
    if (!v.residencia) e.residencia = 'Elige dónde resides'
    if (v.residencia === 'Chile' && !v.region) e.region = 'Elige tu región'
    if (v.ciudad.trim().length < 2) e.ciudad = 'Escribe tu ciudad'
    if (!v.situacion) e.situacion = 'Elige tu situación profesional'
  }
  if (paso === 2) {
    if (!v.masterclass) e.masterclass = 'Elige una masterclass'
    if (!v.consentimiento) e.consentimiento = 'Debes autorizar el uso de tus datos para inscribirte'
  }
  return e
}

const PASO_DE_CAMPO: Record<string, number> = {
  nombre: 0, apellidos: 0, email: 0, telefono: 0,
  residencia: 1, region: 1, ciudad: 1, situacion: 1, otro: 1,
  masterclass: 2, consentimiento: 2,
}

export function InscripcionForm({
  fija,
  opciones,
  titulo,
}: {
  /** Masterclass ya elegida (página de una masterclass) */
  fija?: OpcionMasterclass
  /** Masterclass disponibles por perfil (formulario general) */
  opciones?: (OpcionMasterclass & { publico: string[] })[]
  titulo?: string
}) {
  const router = useRouter()
  const [paso, setPaso] = useState(0)
  const [v, setV] = useState<Valores>({ ...VACIO, masterclass: fija?.id ?? '' })
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [enviando, start] = useTransition()
  const [utm, setUtm] = useState<Record<string, string>>({})
  const t0 = useRef(0)
  const tope = useRef<HTMLDivElement>(null)

  useEffect(() => {
    t0.current = Date.now()
    const q = new URLSearchParams(window.location.search)
    const u: Record<string, string> = {}
    for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content']) {
      const x = q.get(k)
      if (x) u[k] = x
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lectura única de la URL en el navegador
    setUtm(u)
  }, [])

  const set = <K extends keyof Valores>(k: K, val: Valores[K]) => {
    setV((x) => ({ ...x, [k]: val }))
    if (errores[k as string]) setErrores((e) => ({ ...e, [k]: '' }))
  }

  function irA(n: number) {
    setPaso(n)
    setMensaje(null)
    requestAnimationFrame(() => tope.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }))
  }
  function siguiente() {
    const e = validarPaso(paso, v)
    setErrores((x) => ({ ...x, ...e }))
    if (Object.keys(e).length === 0) irA(paso + 1)
  }

  const perfil = v.situacion ? perfilDesdeSituacion(v.situacion) : null
  const disponibles = fija ? [] : (opciones ?? []).filter((o) => (perfil ? o.publico.includes(perfil) : false))

  // Si el perfil cambia y la masterclass elegida ya no corresponde, se limpia
  useEffect(() => {
    if (fija || !v.masterclass || v.masterclass === FUTURA) return
    if (!disponibles.some((o) => o.id === v.masterclass)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sincroniza la elección con el perfil
      setV((x) => ({ ...x, masterclass: '' }))
    }
  }, [perfil]) // eslint-disable-line react-hooks/exhaustive-deps

  function enviar() {
    const e = { ...validarPaso(0, v), ...validarPaso(1, v), ...validarPaso(2, v) }
    if (Object.keys(e).length) {
      setErrores(e)
      irA(Math.min(...Object.keys(e).map((k) => PASO_DE_CAMPO[k] ?? 2)))
      return
    }
    const fd = new FormData()
    fd.set('nombre', v.nombre)
    fd.set('apellidos', v.apellidos)
    fd.set('email', v.email)
    fd.set('telefono', v.telefono)
    fd.set('residencia', v.residencia)
    fd.set('region', v.region)
    fd.set('ciudad', v.ciudad)
    fd.set('situacion', v.situacion)
    fd.set('otro', v.otro)
    fd.set('masterclass', v.masterclass)
    fd.set('consentimiento', v.consentimiento ? '1' : '0')
    fd.set('sitio_web', '')
    fd.set('t0', String(t0.current))
    for (const [k, x] of Object.entries(utm)) fd.set(k, x)
    start(async () => {
      const r = await inscribirse(fd)
      if (r.ok) {
        router.push(r.destino)
        return
      }
      if (r.errores) {
        setErrores(r.errores)
        irA(Math.min(...Object.keys(r.errores).map((k) => PASO_DE_CAMPO[k] ?? 2)))
      }
      setMensaje(r.mensaje ?? (r.errores ? null : 'No pudimos completar tu inscripción. Intenta nuevamente.'))
    })
  }

  return (
    <div ref={tope} className="scroll-mt-28">
      <div className="mb-5">
        <div className="mb-3 flex items-center justify-between text-[12.5px] font-semibold tracking-wide text-[color:var(--muted)]">
          <span>{titulo ?? PASOS[paso]}</span>
          <span>
            Paso {paso + 1} de {PASOS.length}
          </span>
        </div>
        <div className="f-progress" role="progressbar" aria-valuemin={1} aria-valuemax={PASOS.length} aria-valuenow={paso + 1}>
          <b style={{ width: `${((paso + 1) / PASOS.length) * 100}%` }} />
        </div>
      </div>

      <form
        noValidate
        onSubmit={(ev) => {
          ev.preventDefault()
          if (paso < PASOS.length - 1) siguiente()
          else enviar()
        }}
      >
        <input className="hp" type="text" name="sitio_web" tabIndex={-1} autoComplete="off" aria-hidden="true" />

        {paso === 0 ? (
          <div key="p0" className="f-step grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo id="nombre" label="Nombre" error={errores.nombre}>
                <input id="nombre" className="f-input" value={v.nombre} onChange={(e) => set('nombre', e.target.value)} autoComplete="given-name" aria-invalid={!!errores.nombre} />
              </Campo>
              <Campo id="apellidos" label="Apellidos" error={errores.apellidos}>
                <input id="apellidos" className="f-input" value={v.apellidos} onChange={(e) => set('apellidos', e.target.value)} autoComplete="family-name" aria-invalid={!!errores.apellidos} />
              </Campo>
            </div>
            <Campo id="email" label="Correo electrónico" error={errores.email}>
              <input id="email" type="email" inputMode="email" className="f-input" placeholder="tucorreo@ejemplo.cl" value={v.email} onChange={(e) => set('email', e.target.value)} autoComplete="email" aria-invalid={!!errores.email} />
            </Campo>
            <Campo id="telefono" label="Teléfono / WhatsApp" error={errores.telefono}>
              <input id="telefono" type="tel" inputMode="tel" className="f-input" placeholder="+56 9 1234 5678" value={v.telefono} onChange={(e) => set('telefono', e.target.value)} autoComplete="tel" aria-invalid={!!errores.telefono} />
            </Campo>
          </div>
        ) : null}

        {paso === 1 ? (
          <div key="p1" className="f-step grid gap-5">
            <fieldset>
              <legend className="mb-2 text-[13.5px] font-semibold text-[color:var(--ink-soft)]">¿Dónde resides?</legend>
              <div className="f-seg">
                {(['Chile', 'Extranjero'] as const).map((o) => (
                  <button key={o} type="button" aria-pressed={v.residencia === o} onClick={() => set('residencia', o)}>
                    {o}
                  </button>
                ))}
              </div>
              {errores.residencia ? <span className="f-err">{errores.residencia}</span> : null}
            </fieldset>

            <div className={`grid gap-4 ${v.residencia === 'Chile' ? 'sm:grid-cols-2' : ''}`}>
              {v.residencia === 'Chile' ? (
                <Campo id="region" label="Región" error={errores.region}>
                  <select id="region" className="f-input" value={v.region} onChange={(e) => set('region', e.target.value)} aria-invalid={!!errores.region}>
                    <option value="">Selecciona…</option>
                    {REGIONES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </Campo>
              ) : null}
              <Campo id="ciudad" label="Ciudad" error={errores.ciudad}>
                <input id="ciudad" className="f-input" value={v.ciudad} onChange={(e) => set('ciudad', e.target.value)} autoComplete="address-level2" aria-invalid={!!errores.ciudad} />
              </Campo>
            </div>

            <fieldset>
              <legend className="mb-2 text-[13.5px] font-semibold text-[color:var(--ink-soft)]">Tu situación profesional actual</legend>
              <div className="grid gap-2.5">
                {PERFILES.map((p) => (
                  <button key={p.id} type="button" className="f-opt" aria-pressed={v.situacion === p.situacion} onClick={() => set('situacion', p.situacion)}>
                    <span className="radio">
                      <Check size={13} strokeWidth={3} />
                    </span>
                    {p.situacion === 'Otro' ? 'Otra carrera de la salud' : p.situacion}
                  </button>
                ))}
              </div>
              {v.situacion === 'Otro' ? (
                <div className="f-step mt-3">
                  <Campo id="otro" label="¿Cuál? (opcional)">
                    <input id="otro" className="f-input" value={v.otro} onChange={(e) => set('otro', e.target.value)} placeholder="Ej.: Nutrición, Fonoaudiología…" />
                  </Campo>
                </div>
              ) : null}
              {errores.situacion ? <span className="f-err">{errores.situacion}</span> : null}
            </fieldset>
          </div>
        ) : null}

        {paso === 2 ? (
          <div key="p2" className="f-step grid gap-5">
            {fija ? (
              <div className="rounded-2xl border border-[color:var(--line)] bg-[color:var(--canvas)] p-4">
                <p className="eyebrow mb-1.5 text-[color:var(--muted)]">Te inscribes en</p>
                <p className="font-display text-[19px] leading-tight">{fija.titulo}</p>
                <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-[color:var(--ink-soft)]">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar size={15} /> {fija.fecha}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock size={15} /> {fija.hora} hrs (hora de Chile)
                  </span>
                </p>
              </div>
            ) : (
              <fieldset>
                <legend className="mb-2 text-[13.5px] font-semibold text-[color:var(--ink-soft)]">¿Cuál es la masterclass de tu interés?</legend>
                <div className="grid gap-2.5">
                  {disponibles.map((o) => (
                    <button key={o.id} type="button" className="f-opt" aria-pressed={v.masterclass === o.id} onClick={() => set('masterclass', o.id)}>
                      <span className="radio">
                        <Check size={13} strokeWidth={3} />
                      </span>
                      <span>
                        <b className="block font-semibold">{o.titulo}</b>
                        <small className="opacity-70">
                          {o.instituto} · {o.fecha} · {o.hora} hrs
                        </small>
                      </span>
                    </button>
                  ))}
                  <button type="button" className="f-opt" aria-pressed={v.masterclass === FUTURA} onClick={() => set('masterclass', FUTURA)}>
                    <span className="radio">
                      <Check size={13} strokeWidth={3} />
                    </span>
                    Aún no elijo: avísenme de futuras masterclass
                  </button>
                </div>
                {errores.masterclass ? <span className="f-err">{errores.masterclass}</span> : null}
              </fieldset>
            )}

            <div>
              <div
                role="checkbox"
                aria-checked={v.consentimiento}
                tabIndex={0}
                className="f-consent"
                onClick={() => set('consentimiento', !v.consentimiento)}
                onKeyDown={(e) => {
                  if (e.key === ' ' || e.key === 'Enter') {
                    e.preventDefault()
                    set('consentimiento', !v.consentimiento)
                  }
                }}
              >
                <span className="f-check">
                  <Check size={15} strokeWidth={3} />
                </span>
                <span>
                  Autorizo a Grupo Educacional San Amaro a usar los datos entregados en este formulario para enviarme información de la masterclass de mi interés y de formaciones relacionadas con mi área de titulación.
                </span>
              </div>
              {errores.consentimiento ? <span className="f-err">{errores.consentimiento}</span> : null}
            </div>

            {mensaje ? (
              <p role="alert" className="aviso err">
                {mensaje}
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="mt-6 flex items-center gap-3">
          {paso > 0 ? (
            <button type="button" className="btn" onClick={() => irA(paso - 1)} disabled={enviando} aria-label="Volver al paso anterior">
              <ArrowLeft size={18} />
            </button>
          ) : null}
          <button type="submit" className="btn btn-primary grande flex-1" disabled={enviando}>
            {enviando ? (
              <>
                <span className="inline-block size-4 animate-spin rounded-full border-2 border-white/30 border-t-white" /> Inscribiendo…
              </>
            ) : paso < PASOS.length - 1 ? (
              <>
                Continuar <ArrowRight size={18} className="arrow" />
              </>
            ) : (
              <>
                {fija ? 'Confirmar mi inscripción' : 'Enviar'} <Check size={18} />
              </>
            )}
          </button>
        </div>
        <p className="mt-4 flex items-center justify-center gap-2 text-center text-[12.5px] text-[color:var(--muted)]">
          <ShieldCheck size={14} /> Tus datos se usan solo para esta actividad y para informarte de formaciones afines.
        </p>
      </form>
    </div>
  )
}

function Campo({ id, label, error, children }: { id: string; label: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="f-field">
      <label htmlFor={id}>{label}</label>
      {children}
      {error ? (
        <span className="f-err" role="alert">
          {error}
        </span>
      ) : null}
    </div>
  )
}
