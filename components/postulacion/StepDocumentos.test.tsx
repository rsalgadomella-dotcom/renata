import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { StepDocumentos } from './StepDocumentos'

function makeFile(name: string, type: string, sizeBytes: number) {
  const file = new File([new Uint8Array(sizeBytes)], name, { type })
  return file
}

describe('StepDocumentos', () => {
  it('marks an uploaded PDF as verified and shows the assisted-verification message', async () => {
    const onChange = vi.fn()
    render(<StepDocumentos value={[]} onChange={onChange} onNext={() => {}} onBack={() => {}} />)

    const input = screen.getByLabelText(/solicitud de práctica/i)
    fireEvent.change(input, { target: { files: [makeFile('solicitud.pdf', 'application/pdf', 1000)] } })

    expect(onChange).toHaveBeenCalledWith([
      expect.objectContaining({ tipo: 'SOLICITUD_PRACTICA', verificado: true }),
    ])
  })

  it('blocks advancing until every required document is verified', () => {
    const onNext = vi.fn()
    render(<StepDocumentos value={[]} onChange={() => {}} onNext={onNext} onBack={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: /siguiente/i }))
    expect(onNext).not.toHaveBeenCalled()
    expect(screen.getByText(/sube y verifica todos los documentos/i)).toBeInTheDocument()
  })
})
