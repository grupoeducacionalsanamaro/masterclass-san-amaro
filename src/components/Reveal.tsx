'use client'

import { useEffect, useRef, useState } from 'react'

/** Hace aparecer su contenido (fade + desplazamiento suave) al entrar en pantalla. `delay` escalona tarjetas hermanas. */
export function Reveal({
  children,
  delay = 0,
  tilt = false,
  className = '',
  as: Tag = 'div',
}: {
  children: React.ReactNode
  delay?: number
  tilt?: boolean
  className?: string
  as?: 'div' | 'section' | 'li' | 'article'
}) {
  const ref = useRef<HTMLElement | null>(null)
  const [visto, setVisto] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisto(true)
          io.disconnect()
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -6% 0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  return (
    <Tag
      ref={ref as never}
      className={`reveal ${tilt ? 'tilt' : ''} ${visto ? 'in' : ''} ${className}`}
      style={{ ['--d' as string]: delay }}
    >
      {children}
    </Tag>
  )
}
