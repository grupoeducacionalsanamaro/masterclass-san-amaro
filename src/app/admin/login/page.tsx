import { redirect } from 'next/navigation'
import { AlertCircle, ArrowRight, MailCheck } from 'lucide-react'
import { getAdmin } from '@/lib/auth'
import { iniciarSesion, pedirEnlace } from './actions'

export const metadata = { title: 'Acceso al panel', robots: { index: false } }
export const dynamic = 'force-dynamic'

export default async function Login({ searchParams }: { searchParams: Promise<{ enviado?: string; error?: string }> }) {
  if (await getAdmin()) redirect('/admin')
  const { enviado, error } = await searchParams
  return (
    <main className="centro">
      <div className="ingreso">
        <div className="brand" style={{ justifyContent: 'center', padding: 0, display: 'flex', alignItems: 'center', gap: 12, color: '#fff' }}>
          <span className="mark" style={{ width: 44, height: 44, borderRadius: '50%', background: '#fff', color: '#0d0d0d', display: 'grid', placeItems: 'center', font: '700 15px/1 var(--font-body)' }}>
            SA
          </span>
          <span style={{ font: '600 12px/1.25 var(--font-body)', letterSpacing: '.08em', textTransform: 'uppercase' }}>
            Grupo Educacional
            <br />
            <span style={{ fontWeight: 400, color: '#a7a39b' }}>San Amaro</span>
          </span>
        </div>

        <div className="tarjeta">
          <div>
            <h1>
              Panel de <em>masterclass</em>
            </h1>
            <p style={{ marginTop: 8 }}>Ingresa con tu correo para administrar masterclass, inscritos y correos.</p>
          </div>

          {enviado ? (
            <p className="aviso info" style={{ background: '#14283c', color: '#9cc3e8' }}>
              <MailCheck size={20} /> Si tu correo está autorizado, te enviamos un enlace de acceso. Revisa tu bandeja de entrada.
            </p>
          ) : (
            <>
              <form action={iniciarSesion} style={{ display: 'grid', gap: 16 }}>
                <div>
                  <label htmlFor="email">Correo electrónico</label>
                  <input id="email" name="email" type="email" required autoComplete="username" />
                </div>
                <div>
                  <label htmlFor="password">Contraseña</label>
                  <input id="password" name="password" type="password" required autoComplete="current-password" />
                </div>
                {error ? (
                  <p role="alert" className="aviso err" style={{ background: '#3c1512', color: '#f3a59e' }}>
                    <AlertCircle size={20} /> Correo o contraseña incorrectos, o sin acceso al panel.
                  </p>
                ) : null}
                <button className="btn btn-white" type="submit">
                  Ingresar <ArrowRight size={18} className="arrow" />
                </button>
              </form>

              <details style={{ borderTop: '1px solid rgba(255,255,255,.1)', paddingTop: 16 }}>
                <summary style={{ cursor: 'pointer', color: '#a7a39b', fontSize: 14.5 }}>Prefiero recibir un enlace por correo</summary>
                <form action={pedirEnlace} style={{ display: 'grid', gap: 12, marginTop: 14 }}>
                  <input name="email" type="email" required placeholder="tu correo" aria-label="Correo para el enlace" />
                  <button className="btn btn-outline-light" type="submit">
                    Enviarme el enlace de acceso
                  </button>
                </form>
              </details>
            </>
          )}
        </div>
      </div>
    </main>
  )
}
