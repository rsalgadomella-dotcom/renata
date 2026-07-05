import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { FiltrosPanel } from './FiltrosPanel'

describe('FiltrosPanel', () => {
  beforeEach(() => {
    global.fetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({ consultorios: [{ id: 'c1', nombre: 'CAJ Test' }] }),
    })) as unknown as typeof fetch
  })

  it('lists all 6 regions', () => {
    render(<FiltrosPanel onFiltrosChange={() => {}} />)
    ;['Biobío', 'Ñuble', 'La Araucanía', 'Los Ríos', 'Los Lagos', 'Aysén'].forEach((r) => {
      expect(screen.getByRole('option', { name: r })).toBeInTheDocument()
    })
  })

  it('calls onFiltrosChange when estado changes', () => {
    const onFiltrosChange = vi.fn()
    render(<FiltrosPanel onFiltrosChange={onFiltrosChange} />)
    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'PENDIENTE' } })
    expect(onFiltrosChange).toHaveBeenCalledWith(expect.objectContaining({ estado: 'PENDIENTE' }))
  })

  it('loads consultorios for the selected region and resets consultorioId on region change', async () => {
    const onFiltrosChange = vi.fn()
    render(<FiltrosPanel onFiltrosChange={onFiltrosChange} />)
    fireEvent.change(screen.getByLabelText('Región'), { target: { value: 'Biobío' } })
    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'CAJ Test' })).toBeInTheDocument()
    })
    expect(onFiltrosChange).toHaveBeenCalledWith(expect.objectContaining({ region: 'Biobío', consultorioId: '' }))
  })

  it('calls onFiltrosChange when the search text changes', () => {
    const onFiltrosChange = vi.fn()
    render(<FiltrosPanel onFiltrosChange={onFiltrosChange} />)
    fireEvent.change(screen.getByLabelText('Buscar'), { target: { value: 'Soto' } })
    expect(onFiltrosChange).toHaveBeenCalledWith(expect.objectContaining({ q: 'Soto' }))
  })
})
