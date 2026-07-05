import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import LoginPage from './page'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}))

describe('LoginPage', () => {
  it('muestra RUT, nombre y un único botón Ingresar (sin botones de rol)', () => {
    render(<LoginPage />)
    expect(screen.getByLabelText(/rut/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/nombre/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /ingresar/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /encargado/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /postulante/i })).toBeNull()
  })
})
