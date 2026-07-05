import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import Page from './page'

describe('Portal público', () => {
  it('does not render the removed sections', () => {
    render(<Page />)
    expect(screen.queryByText(/tu hora de atención/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/interés ciudadano/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/dónde enviar la documentación/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /crear cuenta/i })).not.toBeInTheDocument()
  })

  it('keeps the guía de práctica cards that were not removed', () => {
    render(<Page />)
    expect(screen.getByText(/información relevante/i)).toBeInTheDocument()
    expect(screen.getByText(/documentos de postulación/i)).toBeInTheDocument()
    expect(screen.getByText(/en qué lugares puedo realizar mi práctica/i)).toBeInTheDocument()
    expect(screen.getByText(/preguntas frecuentes/i)).toBeInTheDocument()
  })

  it('renders the ClaveÚnica CTA as the last interactive element, after Cómo funciona', () => {
    render(<Page />)
    const comoFunciona = screen.getByText(/¿cómo funciona\?/i)
    const cta = screen.getByRole('link', { name: /ingresar con clave.?única/i })
    expect(comoFunciona.compareDocumentPosition(cta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('does not render a login button in the header', () => {
    render(<Page />)
    expect(screen.queryByRole('link', { name: /iniciar sesión/i })).not.toBeInTheDocument()
  })
})
