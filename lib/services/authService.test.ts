import { describe, it, expect, beforeEach } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { loginSimulado, obtenerUsuario } from './authService'

describe('authService', () => {
  beforeEach(async () => {
    await prisma.usuario.deleteMany()
  })

  it('creates a new Usuario on first login by rut', async () => {
    const usuario = await loginSimulado({
      rut: '10.000.000-1',
      nombre: 'Ana Soto',
      rol: 'POSTULANTE',
    })
    expect(usuario.rut).toBe('10.000.000-1')
    expect(usuario.rol).toBe('POSTULANTE')
  })

  it('reuses the existing Usuario on a second login with the same rut', async () => {
    const first = await loginSimulado({ rut: '10.000.000-1', nombre: 'Ana Soto', rol: 'POSTULANTE' })
    const second = await loginSimulado({ rut: '10.000.000-1', nombre: 'Ana Soto', rol: 'POSTULANTE' })
    expect(second.id).toBe(first.id)
    const count = await prisma.usuario.count()
    expect(count).toBe(1)
  })

  it('returns null for an unknown usuarioId', async () => {
    const usuario = await obtenerUsuario('does-not-exist')
    expect(usuario).toBeNull()
  })
})
