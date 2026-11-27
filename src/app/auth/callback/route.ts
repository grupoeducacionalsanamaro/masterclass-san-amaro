import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { siteUrl } from '@/lib/env'

/** Intercambia el código del enlace mágico por una sesión. El acceso real lo decide admin_users. */
export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get('code')
  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) return NextResponse.redirect(`${siteUrl()}/admin`)
  }
  return NextResponse.redirect(`${siteUrl()}/admin/login?error=1`)
}
