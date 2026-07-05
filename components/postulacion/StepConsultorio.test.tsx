import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { StepConsultorio } from './StepConsultorio'

describe('StepConsultorio', () => {
  beforeEach(() => {
    global.fetch = vi.fn(async (url: string) => {
      if (url.toString().includes('/api/consultorios')) {
        return {
          ok: true,
          json: async () => ({ consultorios: [{ id: 'c1', nombre: 'CAJ Concepción' }] }),
        } as Response
      }
      throw new Error(`unexpected fetch: ${url}`)
    }) as unknown as typeof fetch
  })

  it('lists all 6 regions and loads consultorios after picking one', async () => {
    render(
      <StepConsultorio
        value={{ region: '', consultorioId: '', fecha: '' }}
        onChange={() => {}}
        onSubmit={() => {}}
        onBack={() => {}}
      />
    )

    const regionSelect = screen.getByLabelText(/región/i)
    ;['Biobío', 'Ñuble', 'La Araucanía', 'Los Ríos', 'Los Lagos', 'Aysén'].forEach((r) => {
      expect(screen.getByRole('option', { name: r })).toBeInTheDocument()
    })

    fireEvent.change(regionSelect, { target: { value: 'Biobío' } })

    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'CAJ Concepción' })).toBeInTheDocument()
    })
  })
})
