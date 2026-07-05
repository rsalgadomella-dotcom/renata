import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Timeline } from './Timeline'

describe('Timeline', () => {
  it('shows pendiente state', () => {
    render(<Timeline estado="PENDIENTE" enListaEspera={false} />)
    expect(screen.getByText(/pendiente/i)).toBeInTheDocument()
  })

  it('shows aceptado state with inicio details', () => {
    render(
      <Timeline
        estado="ACEPTADO"
        enListaEspera={false}
        inicioFecha="2026-09-01"
        inicioHora="09:00"
        inicioLugar="CAJ Concepción"
      />
    )
    expect(screen.getByText(/aceptado/i)).toBeInTheDocument()
    expect(screen.getByText(/caj concepción/i)).toBeInTheDocument()
  })

  it('shows rechazado state with motivo', () => {
    render(<Timeline estado="RECHAZADO" enListaEspera={false} motivoRechazo="Documentos incompletos" />)
    expect(screen.getByText(/rechazado/i)).toBeInTheDocument()
    expect(screen.getByText(/documentos incompletos/i)).toBeInTheDocument()
  })

  it('shows lista de espera position when applicable', () => {
    render(<Timeline estado="PENDIENTE" enListaEspera={true} posicionEspera={3} />)
    expect(screen.getByText(/lista de espera/i)).toBeInTheDocument()
    expect(screen.getByText(/posición 3/i)).toBeInTheDocument()
  })
})
