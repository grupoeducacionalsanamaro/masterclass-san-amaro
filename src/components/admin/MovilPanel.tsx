'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'

/**
 * Solo afecta a pantallas angostas (los estilos están bajo @media en globals.css):
 *  - rotula cada celda con el título de su columna, para mostrar las tablas como tarjetas;
 *  - pliega los formularios de filtros detrás de un botón «Filtros».
 * No cambia nada en escritorio: las clases agregadas no tienen estilos fuera del @media.
 */
export function MovilPanel() {
  const pathname = usePathname()

  useEffect(() => {
    const raiz = document.getElementById('contenido')
    if (!raiz) return

    // Solo se toca lo que React ya hidrató: así no se provocan avisos de hidratación.
    const hidratado = (el: Element) => Object.keys(el).some((k) => k.startsWith('__reactFiber$'))

    const procesar = () => {
      raiz.querySelectorAll('table').forEach((t) => {
        if (!hidratado(t)) return
        const cab = Array.from(t.querySelectorAll('thead th')).map((th) => (th.textContent ?? '').trim())
        if (!cab.length) return
        t.querySelectorAll('tbody tr').forEach((tr) => {
          Array.from(tr.children).forEach((td, i) => {
            if (td instanceof HTMLElement && !td.hasAttribute('data-label') && cab[i]) td.setAttribute('data-label', cab[i])
          })
        })
        if (t.closest('.tabla-ins')) return
        // Tablas de cifras (con columnas numéricas) se mantienen como tabla compacta; el resto pasa a tarjetas
        t.classList.add(t.querySelector('thead th.num') && !t.querySelector('tbody button, tbody form') ? 't-comp' : 't-cards')
      })

      raiz.querySelectorAll<HTMLFormElement>('form[method="get"]').forEach((f) => {
        if (f.dataset.fm || f.querySelector('input[name="mc"]') || !hidratado(f)) return
        f.dataset.fm = '1'
        f.classList.add('filtros-m', 'plegado')
        const activos = Array.from(f.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input:not([type=hidden]):not([type=checkbox]), select')).filter((c) => c.value !== '').length
        const b = document.createElement('button')
        b.type = 'button'
        b.className = 'filtros-toggle'
        b.setAttribute('aria-expanded', 'false')
        b.textContent = activos ? `Filtros · ${activos} activo${activos > 1 ? 's' : ''}` : 'Filtros y búsqueda'
        b.addEventListener('click', () => {
          const abierto = f.classList.toggle('plegado') === false
          b.setAttribute('aria-expanded', String(abierto))
          b.classList.toggle('abierto', abierto)
        })
        f.parentElement?.insertBefore(b, f)
      })
    }

    procesar()
    const reintentos = [250, 700, 1500, 3000, 6000].map((ms) => window.setTimeout(procesar, ms))
    let t: number | undefined
    const mo = new MutationObserver(() => {
      window.clearTimeout(t)
      t = window.setTimeout(procesar, 50)
    })
    mo.observe(raiz, { childList: true, subtree: true })
    return () => {
      mo.disconnect()
      reintentos.forEach((r) => window.clearTimeout(r))
      window.clearTimeout(t)
    }
  }, [pathname])

  return null
}
