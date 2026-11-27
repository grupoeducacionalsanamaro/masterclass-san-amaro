/* eslint-disable @next/next/no-img-element */
/**
 * Logo de Grupo Educacional San Amaro: emblema en alta resolución + nombre como texto real
 * (nítido a cualquier tamaño). `sobre="oscuro"` pone el texto en blanco.
 */
export function Logo({ sobre = 'claro', alto = 38, etiqueta, className = '' }: { sobre?: 'claro' | 'oscuro'; alto?: number; etiqueta?: string; className?: string }) {
  const color = sobre === 'oscuro' ? '#ffffff' : '#0d0d0d'
  return (
    <span className={`inline-flex items-center ${className}`} style={{ gap: alto * 0.3 }}>
      <img src="/brand/sa-emblema.webp" alt="" width={alto} height={alto} style={{ height: alto, width: alto, flex: 'none' }} />
      <span style={{ display: 'grid', color, lineHeight: 1.08, fontFamily: 'var(--font-logo), var(--font-body), sans-serif', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.02em', fontSize: alto * 0.3 }}>
        <span>Grupo Educacional</span>
        <span>San Amaro</span>
        {etiqueta ? <span style={{ fontWeight: 500, letterSpacing: '.22em', fontSize: alto * 0.2, opacity: 0.62, marginTop: alto * 0.1 }}>{etiqueta}</span> : null}
      </span>
    </span>
  )
}
