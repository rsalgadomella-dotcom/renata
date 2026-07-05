import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { DrawerRevision } from './DrawerRevision'

const postulacion = {
  id: 'p1',
  folio: 'CAJB-2026-AAAAAA',
  estado: 'PENDIENTE',
  observaciones: null,
  postulante: {
    apellido: 'Soto', domicilio: 'x', comuna: 'Concepción', telefono: '912345678',
    email: 'ana@example.com', universidad: 'UDD', sede: 'Concepción',
    situacionAcademica: 'EGRESADO', usuario: { nombre: 'Ana' },
  },
  documentos: [{ id: 'doc1', tipo: 'CEDULA', verificado: true, mensaje: 'Verificación asistida de formato aprobada.' }],
}

describe('DrawerRevision', () => {
  beforeEach(() => {
    global.fetch = vi.fn(async () => ({ ok: true, json: async () => ({ postulacion }) })) as unknown as typeof fetch
  })

  it('shows postulante info and documento status', () => {
    render(<DrawerRevision postulacion={postulacion} onClose={() => {}} onActualizado={() => {}} />)
    expect(screen.getByText(/Ana Soto/)).toBeInTheDocument()
    expect(screen.getByText(/CEDULA/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /ver/i })).toHaveAttribute('href', '/api/documentos/doc1')
  })

  it('calls onClose when the close button is clicked', () => {
    const onClose = vi.fn()
    render(<DrawerRevision postulacion={postulacion} onClose={onClose} onActualizado={() => {}} />)
    fireEvent.click(screen.getByText('Cerrar'))
    expect(onClose).toHaveBeenCalled()
  })

  it('PATCHes estado=ACEPTADO with inicio fields and calls onActualizado on success', async () => {
    const onActualizado = vi.fn()
    render(<DrawerRevision postulacion={postulacion} onClose={() => {}} onActualizado={onActualizado} />)
    fireEvent.change(screen.getByLabelText(/fecha de inicio/i), { target: { value: '2026-09-01' } })
    fireEvent.change(screen.getByLabelText(/hora de inicio/i), { target: { value: '09:00' } })
    fireEvent.change(screen.getByLabelText(/lugar/i), { target: { value: 'CAJ Concepción' } })
    fireEvent.click(screen.getByRole('button', { name: /^aprobar$/i }))
    await waitFor(() => expect(onActualizado).toHaveBeenCalled())
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/encargado/postulaciones/p1',
      expect.objectContaining({ method: 'PATCH' })
    )
  })

  it('PATCHes estado=RECHAZADO with motivo and calls onActualizado on success', async () => {
    const onActualizado = vi.fn()
    render(<DrawerRevision postulacion={postulacion} onClose={() => {}} onActualizado={onActualizado} />)
    fireEvent.change(screen.getByLabelText(/motivo/i), { target: { value: 'Documentos incompletos' } })
    fireEvent.click(screen.getByRole('button', { name: /^rechazar$/i }))
    await waitFor(() => expect(onActualizado).toHaveBeenCalled())
  })

  it('shows an error message when the PATCH fails', async () => {
    global.fetch = vi.fn(async () => ({
      ok: false,
      json: async () => ({ error: 'motivoRechazo es requerido para rechazar' }),
    })) as unknown as typeof fetch
    render(<DrawerRevision postulacion={postulacion} onClose={() => {}} onActualizado={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: /^rechazar$/i }))
    await waitFor(() => {
      expect(screen.getByText('motivoRechazo es requerido para rechazar')).toBeInTheDocument()
    })
  })
})
