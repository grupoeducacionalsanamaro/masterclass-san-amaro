/** Celda CSV segura: comillas escapadas y sin inyección de fórmulas al abrir en Excel. */
export function celda(v: unknown): string {
  let s = v === null || v === undefined ? '' : String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return `"${s.replace(/"/g, '""')}"`
}

/** CSV con BOM (Excel lo abre con tildes bien) a partir de una cabecera y filas de valores. */
export function crearCsv(cabecera: string[], filas: unknown[][]): string {
  return '﻿' + [cabecera.map(celda).join(','), ...filas.map((f) => f.map(celda).join(','))].join('\r\n')
}

export function respuestaCsv(csv: string, nombre: string): Response {
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${nombre}-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  })
}
