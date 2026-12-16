import { describe, expect, it } from 'vitest'
import { limpiarCorreo, sugerirCorreo } from '../correo'
import { limpiarEmail, correoCorregido } from '../leads'

describe('sugerirCorreo', () => {
  it('corrige nombres de proveedor mal escritos', () => {
    expect(sugerirCorreo('jade101001@gamail.com')).toBe('jade101001@gmail.com')
    expect(sugerirCorreo('docmiguelromero.slaud@gmail.com')).toBeNull() // error en el usuario: no se puede adivinar
    expect(sugerirCorreo('ana@gmial.com')).toBe('ana@gmail.com')
    expect(sugerirCorreo('ana@hotmial.com')).toBe('ana@hotmail.com')
    expect(sugerirCorreo('ana@outlok.es')).toBe('ana@outlook.es')
  })
  it('corrige terminaciones mal escritas', () => {
    expect(sugerirCorreo('ana@gmail.con')).toBe('ana@gmail.com')
    expect(sugerirCorreo('ana@gmail.co')).toBe('ana@gmail.com')
    expect(sugerirCorreo('ana@hotmail.vom')).toBe('ana@hotmail.com')
    expect(sugerirCorreo('ana@empresa.con')).toBe('ana@empresa.com')
    expect(sugerirCorreo('ana@udd.co')).toBe('ana@udd.cl')
  })
  it('no toca correos bien escritos', () => {
    expect(sugerirCorreo('ana@gmail.com')).toBeNull()
    expect(sugerirCorreo('ana@hotmail.cl')).toBeNull()
    expect(sugerirCorreo('ana@yahoo.com.ar')).toBeNull()
    expect(sugerirCorreo('ana@ug.uchile.cl')).toBeNull()
    expect(sugerirCorreo('ana@empresa.co')).toBeNull()
    expect(sugerirCorreo('no-es-correo')).toBeNull()
  })
  it('limpiarEmail aplica la corrección y la informa', () => {
    expect(limpiarEmail(' Ana@Gmail.CON ')).toBe('ana@gmail.com')
    expect(correoCorregido('ana@gmail.con')).toBe(true)
    expect(correoCorregido('ana@gmail.com')).toBe(false)
    expect(limpiarCorreo('e:ana@x.cl')).toBe('ana@x.cl')
  })
})
