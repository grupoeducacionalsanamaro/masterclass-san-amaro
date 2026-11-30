import type { Metadata, Viewport } from 'next'
import { Fraunces, Inter, Montserrat } from 'next/font/google'
import './globals.css'

const display = Fraunces({
  subsets: ['latin'],
  style: ['normal', 'italic'],
  weight: ['300', '400', '600'],
  variable: '--font-display',
  display: 'swap',
})
const logoFont = Montserrat({ subsets: ['latin'], weight: ['500', '800'], variable: '--font-logo', display: 'swap' })
const body = Inter({ subsets: ['latin'], variable: '--font-body', display: 'swap' })

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'),
  title: { default: 'Masterclass gratuitas | Grupo Educacional San Amaro', template: '%s | Grupo Educacional San Amaro' },
  description: 'Masterclass online y gratuitas para profesionales de la salud, de los institutos del Grupo Educacional San Amaro.',
  // Imagen por defecto al compartir cualquier enlace del sitio: el logo de San Amaro.
  // Las masterclass la reemplazan con su propia imagen (ver app/m/[slug]).
  openGraph: {
    siteName: 'Grupo Educacional San Amaro',
    locale: 'es_CL',
    type: 'website',
    images: [{ url: '/brand/og-default.jpg', width: 1200, height: 630, alt: 'Grupo Educacional San Amaro' }],
  },
  twitter: { card: 'summary_large_image', images: ['/brand/og-default.jpg'] },
}

export const viewport: Viewport = { themeColor: '#0d0d0d' }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${display.variable} ${body.variable} ${logoFont.variable}`} data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        {/* Tema guardado del panel (claro/oscuro): se aplica antes de pintar para evitar el parpadeo */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem('mc-tema');if(t==='dark'||t==='light')document.documentElement.setAttribute('data-mc-tema',t)}catch(e){}`,
          }}
        />
      </head>
      <body>
        {children}
        {/* Sin JavaScript el contenido que aparece al hacer scroll debe verse igual */}
        <noscript>
          <style>{`.reveal{opacity:1!important;transform:none!important}`}</style>
        </noscript>
      </body>
    </html>
  )
}
