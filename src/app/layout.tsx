import type { Metadata } from 'next'
import { Geist } from 'next/font/google'
import './globals.css'

const geist = Geist({ variable: '--font-geist-sans', subsets: ['latin'] })

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'),
  title: { default: 'Masterclass gratuitas | Grupo Educacional San Amaro', template: '%s | Grupo Educacional San Amaro' },
  description: 'Masterclass online y gratuitas para profesionales de la salud, de los institutos del Grupo Educacional San Amaro.',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={geist.variable}>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  )
}
