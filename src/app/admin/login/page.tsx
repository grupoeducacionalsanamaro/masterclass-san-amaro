import { redirect } from 'next/navigation'
import { getAdmin } from '@/lib/auth'
import { iniciarSesion, pedirEnlace } from './actions'

export const metadata = { title: 'Acceso al panel', robots: { index: false } }
export const dynamic = 'force-dynamic'

export default async function Login({ searchParams }: { searchParams: Promise<{ enviado?: string; error?: string }> }) {
  if (await getAdmin()) redirect('/admin')
  const { enviado, error } = await searchParams
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4">
      <div className="card p-8">
        <h1 className="text-2xl font-bold text-navy">Panel de administración</h1>
        <p className="mt-1 text-sm text-muted">Masterclass · Grupo Educacional San Amaro</p>

        {enviado ? (
          <p className="mt-6 rounded-lg bg-gold-soft p-4 text-sm">Si tu correo está autorizado, te enviamos un enlace de acceso. Revisa tu bandeja de entrada.</p>
        ) : (
          <>
            <form action={iniciarSesion} className="mt-6 space-y-4">
              <div>
                <label htmlFor="email" className="label">Correo electrónico</label>
                <input id="email" name="email" type="email" required autoComplete="username" className="input" />
              </div>
              <div>
                <label htmlFor="password" className="label">Contraseña</label>
                <input id="password" name="password" type="password" required autoComplete="current-password" className="input" />
              </div>
              {error ? <p role="alert" className="text-sm text-red-700">Correo o contraseña incorrectos, o sin acceso al panel.</p> : null}
              <button className="btn btn-primary w-full" type="submit">Ingresar</button>
            </form>

            <details className="mt-6 border-t border-line pt-4 text-sm">
              <summary className="cursor-pointer text-muted">Prefiero recibir un enlace por correo</summary>
              <form action={pedirEnlace} className="mt-3 space-y-3">
                <input name="email" type="email" required placeholder="tu correo" aria-label="Correo para el enlace" className="input" />
                <button className="btn btn-ghost w-full" type="submit">Enviarme el enlace de acceso</button>
              </form>
            </details>
          </>
        )}
      </div>
    </main>
  )
}
