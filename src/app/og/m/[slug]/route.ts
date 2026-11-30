import sharp from 'sharp'
import { imagenUrl } from '@/lib/env'
import { masterclassPorSlug } from '@/lib/publico'

export const dynamic = 'force-dynamic'

/**
 * Imagen para compartir el enlace de una masterclass (WhatsApp, redes): la imagen que se cargó
 * en el panel, recortada a 1200×630 y convertida a JPEG (WhatsApp no siempre muestra WebP).
 * Si la masterclass no tiene imagen, no hay nada que servir: la página usa el logo por defecto.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  if (!/^[a-z0-9-]{1,100}$/.test(slug)) return new Response('No encontrado', { status: 404 })
  const m = await masterclassPorSlug(slug) // solo devuelve masterclass publicadas o cerradas
  const url = m ? imagenUrl(m.imagen_path) : null
  if (!url) return new Response('Sin imagen', { status: 404 })

  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000) })
    if (!r.ok) return new Response('Sin imagen', { status: 404 })
    const salida = await sharp(Buffer.from(await r.arrayBuffer()))
      .rotate()
      .resize(1200, 630, { fit: 'cover', position: 'attention' })
      .jpeg({ quality: 84, mozjpeg: true })
      .toBuffer()
    return new Response(new Uint8Array(salida), {
      headers: {
        'Content-Type': 'image/jpeg',
        // El enlace lleva ?v=<versión de la imagen>: si se cambia la imagen, cambia la URL y se refresca.
        'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
      },
    })
  } catch {
    return new Response('Error al procesar la imagen', { status: 502 })
  }
}
