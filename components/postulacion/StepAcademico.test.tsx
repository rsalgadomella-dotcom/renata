import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { StepAcademico } from './StepAcademico'

const emptyValue = { universidad: '', sede: '', situacionAcademica: 'EGRESADO' as const, anioEgreso: '' }

describe('StepAcademico', () => {
  it('calls onNext when required fields are filled', () => {
    const onNext = vi.fn()
    render(<StepAcademico value={emptyValue} onChange={() => {}} onNext={onNext} onBack={() => {}} />)
    fireEvent.change(screen.getByLabelText(/universidad/i), { target: { value: 'UDD' } })
    fireEvent.change(screen.getByLabelText(/sede/i), { target: { value: 'Concepción' } })
    fireEvent.click(screen.getByRole('button', { name: /siguiente/i }))
    expect(onNext).toHaveBeenCalled()
  })

  it('calls onBack when the back button is pressed', () => {
    const onBack = vi.fn()
    render(<StepAcademico value={emptyValue} onChange={() => {}} onNext={() => {}} onBack={onBack} />)
    fireEvent.click(screen.getByRole('button', { name: /atrás/i }))
    expect(onBack).toHaveBeenCalled()
  })
})
