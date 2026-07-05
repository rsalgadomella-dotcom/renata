import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { StepDatosPersonales } from './StepDatosPersonales'

const emptyValue = {
  nombre: '', apellido: '', rut: '', fechaNacimiento: '', domicilio: '', comuna: '', telefono: '', email: '',
}

describe('StepDatosPersonales', () => {
  it('calls onNext with the entered values when the form is valid', () => {
    const onNext = vi.fn()
    render(<StepDatosPersonales value={emptyValue} onChange={() => {}} onNext={onNext} />)

    fireEvent.change(screen.getByLabelText(/nombre/i), { target: { value: 'Ana' } })
    fireEvent.change(screen.getByLabelText(/apellido/i), { target: { value: 'Soto' } })
    fireEvent.change(screen.getByLabelText(/rut/i), { target: { value: '11.111.111-1' } })
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'ana@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: /siguiente/i }))

    expect(onNext).toHaveBeenCalled()
  })

  it('blocks advancing when required fields are empty', () => {
    const onNext = vi.fn()
    render(<StepDatosPersonales value={emptyValue} onChange={() => {}} onNext={onNext} />)
    fireEvent.click(screen.getByRole('button', { name: /siguiente/i }))
    expect(onNext).not.toHaveBeenCalled()
    expect(screen.getByText(/completa los campos requeridos/i)).toBeInTheDocument()
  })
})
