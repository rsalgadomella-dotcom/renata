import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import LoginPage from './page'

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
  }),
}))

describe('LoginPage', () => {
  it('renders RUT input, name input, and role selector', () => {
    render(<LoginPage />)
    expect(screen.getByLabelText(/rut/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/nombre/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /postulante/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /encargado/i })).toBeInTheDocument()
  })
})
