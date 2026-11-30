import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

/**
 * Refresca la sesión de Supabase y hace la verificación optimista de /admin/*.
 * La autorización real (usuario en admin_users y activo) se vuelve a comprobar en cada
 * página y Server Action del panel (PLAN.md §11).
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request })
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list) {
        list.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
      },
    },
  })
  // getClaims valida el JWT localmente y solo refresca la sesión cuando está por vencer
  const { data } = await supabase.auth.getClaims()
  const { pathname } = request.nextUrl
  if (pathname.startsWith('/admin') && pathname !== '/admin/login' && !data?.claims) {
    const url = request.nextUrl.clone()
    url.pathname = '/admin/login'
    url.search = ''
    return NextResponse.redirect(url)
  }
  response.headers.set('X-Robots-Tag', pathname.startsWith('/admin') ? 'noindex, nofollow' : '')
  return response
}

export const config = {
  matcher: ['/admin/:path*', '/auth/:path*'],
}
