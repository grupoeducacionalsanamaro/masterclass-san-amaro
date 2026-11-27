'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'

/**
 * Formulario de Jotform incrustado (PLAN.md §8.2). Precarga los campos ocultos por URL,
 * ajusta la altura y redirige a /gracias al completarse.
 */
export function JotformEmbed({ formId, params }: { formId: string; params: Record<string, string> }) {
  const router = useRouter()
  const ref = useRef<HTMLIFrameElement>(null)
  const [alto, setAlto] = useState(900)

  // Arma la URL en el navegador (captura los utm_* de la página) y la asigna directamente al iframe.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    const utm: Record<string, string> = {}
    for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content']) {
      const v = q.get(k)
      if (v) utm[k] = v
    }
    const qs = new URLSearchParams({ ...params, ...utm, isIframeEmbed: '1' }).toString()
    if (ref.current) ref.current.src = `https://form.jotform.com/${formId}?${qs}`
  }, [formId, params])

  useEffect(() => {
    function onMessage(ev: MessageEvent) {
      if (!/^https:\/\/([a-z0-9-]+\.)?jotform\.com$/i.test(ev.origin)) return
      if (ev.source !== ref.current?.contentWindow) return
      const d = typeof ev.data === 'string' ? ev.data : ''
      if (d.startsWith('setHeight:')) {
        const h = Number(d.split(':')[1])
        if (Number.isFinite(h) && h > 200) setAlto(h + 20)
      } else if (d.includes('submission-completed')) {
        router.push('/gracias')
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [router])

  return <iframe ref={ref} title="Formulario de inscripción" style={{ width: '100%', height: alto, border: 0 }} allow="geolocation" />
}
