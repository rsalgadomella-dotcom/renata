import { describe, it, expect } from 'vitest'
import { normalizarRut, rutEsValido } from './rut'

describe('normalizarRut', () => {
  it('quita puntos y deja guión + DV en mayúscula', () => {
    expect(normalizarRut('22.222.222-2')).toBe('22222222-2')
    expect(normalizarRut('11.111.111-1')).toBe('11111111-1')
    expect(normalizarRut('12345678-5')).toBe('12345678-5')
    expect(normalizarRut('6000000-k')).toBe('6000000-K')
  })
})

describe('rutEsValido', () => {
  it('acepta RUTs con dígito verificador correcto', () => {
    expect(rutEsValido('11.111.111-1')).toBe(true)
    expect(rutEsValido('22222222-2')).toBe(true)
    expect(rutEsValido('12.345.678-5')).toBe(true)
    expect(rutEsValido('6.000.000-K')).toBe(true)
  })

  it('rechaza RUTs con dígito verificador incorrecto o mal formados', () => {
    expect(rutEsValido('10.000.000-1')).toBe(false)
    expect(rutEsValido('11111111-2')).toBe(false)
    expect(rutEsValido('abc')).toBe(false)
    expect(rutEsValido('123')).toBe(false)
  })
})
