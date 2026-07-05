import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { TablaPostulaciones } from './TablaPostulaciones'

const postulaciones = [
  {
    id: 'p1',
    folio: 'CAJB-2026-AAAAAA',
    estado: 'PENDIENTE',
    postulante: { apellido: 'Soto', usuario: { nombre: 'Ana' } },
    cupo: { fecha: '2026-08-01', consultorio: { nombre: 'CAJ Concepción' } },
  },
]

describe('TablaPostulaciones', () => {
  it('renders a row per postulación with folio, nombre, consultorio, estado', () => {
    render(<TablaPostulaciones postulaciones={postulaciones} onSeleccionar={() => {}} />)
    expect(screen.getByText('CAJB-2026-AAAAAA')).toBeInTheDocument()
    expect(screen.getByText(/Ana Soto/)).toBeInTheDocument()
    expect(screen.getByText('CAJ Concepción')).toBeInTheDocument()
    expect(screen.getByText('PENDIENTE')).toBeInTheDocument()
  })

  it('calls onSeleccionar with the row id when clicked', () => {
    const onSeleccionar = vi.fn()
    render(<TablaPostulaciones postulaciones={postulaciones} onSeleccionar={onSeleccionar} />)
    fireEvent.click(screen.getByText('CAJB-2026-AAAAAA'))
    expect(onSeleccionar).toHaveBeenCalledWith('p1')
  })

  it('shows an empty state when there are no postulaciones', () => {
    render(<TablaPostulaciones postulaciones={[]} onSeleccionar={() => {}} />)
    expect(screen.getByText(/no hay postulaciones/i)).toBeInTheDocument()
  })
})
