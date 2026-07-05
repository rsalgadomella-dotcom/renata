import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { ReportesDashboard } from './ReportesDashboard'

const mockData = {
  kpis: { total: 4, pendientes: 2, aceptadas: 1, rechazadas: 1, enListaEspera: 1, tasaAprobacion: 50 },
  volumenPorRegion: [
    { region: 'Biobío', total: 2 },
    { region: 'Ñuble', total: 0 },
    { region: 'La Araucanía', total: 0 },
    { region: 'Los Ríos', total: 0 },
    { region: 'Los Lagos', total: 0 },
    { region: 'Aysén', total: 1 },
  ],
  volumenPorMes: [{ mes: '2026-07', total: 4 }],
}

describe('ReportesDashboard', () => {
  beforeEach(() => {
    global.fetch = vi.fn(async () => ({ ok: true, json: async () => mockData })) as unknown as typeof fetch
  })

  it('renders KPI totals after fetching', async () => {
    render(<ReportesDashboard />)
    await waitFor(() => {
      expect(screen.getByText('4')).toBeInTheDocument()
    })
    expect(screen.getByText('50%')).toBeInTheDocument()
  })

  it('renders all 6 region labels in the volumen chart', async () => {
    render(<ReportesDashboard />)
    await waitFor(() => {
      expect(screen.getByText('Biobío')).toBeInTheDocument()
    })
    ;['Ñuble', 'La Araucanía', 'Los Ríos', 'Los Lagos', 'Aysén'].forEach((r) => {
      expect(screen.getByText(r)).toBeInTheDocument()
    })
  })
})
