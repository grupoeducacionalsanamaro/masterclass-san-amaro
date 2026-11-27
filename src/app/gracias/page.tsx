import Link from 'next/link'
import { ArrowRight, Mail } from 'lucide-react'
import { SiteFooter, SiteHeader } from '@/components/SiteHeader'

export const metadata = { title: 'Inscripción recibida', robots: { index: false } }

const MENSAJES: Record<string, { t: string; d: string }> = {
  confirmada: { t: '¡Tu cupo está confirmado!', d: 'Te enviamos un correo de confirmación con los detalles. Revisa también tu carpeta de spam.' },
  ya_inscrito: { t: 'Ya estabas inscrito/a', d: 'Tu cupo sigue confirmado. Te reenviamos el correo de confirmación por si lo necesitas.' },
  duplicada: { t: 'Ya recibimos tu inscripción', d: 'Tu inscripción ya estaba registrada. Revisa tu correo.' },
  sin_cupo: { t: 'Los cupos se agotaron', d: 'No alcanzamos a reservarte un lugar, pero te avisaremos de las próximas masterclass.' },
  interesado: { t: '¡Listo, te avisaremos!', d: 'Guardamos tus datos. Apenas publiquemos una masterclass para tu área, te escribiremos.' },
}

export default async function Gracias({ searchParams }: { searchParams: Promise<{ r?: string }> }) {
  const { r } = await searchParams
  const msg = MENSAJES[r ?? 'confirmada'] ?? MENSAJES.confirmada
  const exito = r !== 'sin_cupo'

  return (
    <div className="site">
      <SiteHeader />
      <main className="grid min-h-[100svh] place-items-center px-6 pb-16 pt-36">
        <div className="reg-card w-full max-w-xl text-center">
          <svg className="check-draw mx-auto mb-6" width="84" height="84" viewBox="0 0 84 84" fill="none" aria-hidden="true">
            <circle cx="42" cy="42" r="38" stroke={exito ? '#0d0d0d' : '#bdbab3'} strokeWidth="3" />
            {exito ? <path d="M26 43l11 11 21-24" stroke="#0d0d0d" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /> : <path d="M28 42h28" stroke="#66625b" strokeWidth="4" strokeLinecap="round" />}
          </svg>
          <h1 className="display text-[clamp(30px,5vw,44px)]">{msg.t}</h1>
          <p className="mx-auto mt-4 max-w-md text-[17px] text-[color:var(--muted)]">{msg.d}</p>
          {r === 'confirmada' || !r ? (
            <p className="mx-auto mt-6 flex max-w-md items-start gap-3 rounded-2xl bg-[color:var(--canvas)] p-4 text-left text-[14.5px] text-[color:var(--ink-soft)]">
              <Mail size={20} className="mt-0.5 flex-none" />
              <span>El enlace de acceso a la masterclass te llegará por correo antes del inicio. No lo compartas.</span>
            </p>
          ) : null}
          <Link href="/#masterclass" className="btn btn-primary grande mt-8">
            Ver otras masterclass <ArrowRight size={18} className="arrow" />
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
