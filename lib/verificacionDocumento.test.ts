import { describe, it, expect } from 'vitest'
import { verificarFormato } from './verificacionDocumento'

describe('verificarFormato', () => {
  it('accepts a PDF under the size limit', () => {
    const r = verificarFormato({ nombreArchivo: 'certificado.pdf', tamanioBytes: 500_000, tipoMime: 'application/pdf' })
    expect(r.verificado).toBe(true)
    expect(r.mensaje).toMatch(/verificación asistida de formato/i)
  })

  it('rejects an unsupported mime type', () => {
    const r = verificarFormato({ nombreArchivo: 'notas.docx', tamanioBytes: 100_000, tipoMime: 'application/msword' })
    expect(r.verificado).toBe(false)
    expect(r.mensaje).toMatch(/formato no soportado/i)
  })

  it('rejects a file over the size limit', () => {
    const r = verificarFormato({ nombreArchivo: 'foto.jpg', tamanioBytes: 10_000_000, tipoMime: 'image/jpeg' })
    expect(r.verificado).toBe(false)
    expect(r.mensaje).toMatch(/tamaño/i)
  })

  it('rejects an empty file', () => {
    const r = verificarFormato({ nombreArchivo: 'vacio.pdf', tamanioBytes: 0, tipoMime: 'application/pdf' })
    expect(r.verificado).toBe(false)
    expect(r.mensaje).toMatch(/vacío/i)
  })
})
