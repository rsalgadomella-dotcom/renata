import { describe, it, expect, beforeEach } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { loginSimulado, obtenerUsuario } from './authService'

describe('authService', () => {
  beforeEach(async () => {
    // Orden FK-seguro: limpiar dependientes antes de Usuario para no violar
    // la llave foránea si otro archivo de test dejó postulantes. Nunca borra Consultorio.
    await prisma.documento.deleteMany()
    await prisma.postulacion.deleteMany()
    await prisma.cupoConsultorio.deleteMany()
    await prisma.postulante.deleteMany()
    await prisma.usuario.deleteMany()
  })

  it('crea un Usuario POSTULANTE en el primer ingreso, con el RUT normalizado', async () => {
    const usuario = await loginSimulado({ rut: '12.345.678-5', nombre: 'Ana Soto' })
    expect(usuario.rut).toBe('12345678-5')
    expect(usuario.rol).toBe('POSTULANTE')
  })

  it('nunca crea un ENCARGADO vía login', async () => {
    const usuario = await loginSimulado({ rut: '12.345.678-5', nombre: 'Ana Soto' })
    expect(usuario.rol).toBe('POSTULANTE')
  })

  it('conserva el rol de un ENCARGADO pre-registrado (seed) e ignora el nombre enviado', async () => {
    await prisma.usuario.create({
      data: { rut: '22222222-2', nombre: 'Encargado Real', rol: 'ENCARGADO' },
    })
    const usuario = await loginSimulado({ rut: '22.222.222-2', nombre: 'Nombre Ignorado' })
    expect(usuario.rol).toBe('ENCARGADO')
    expect(usuario.nombre).toBe('Encargado Real')
  })

  it('reutiliza el Usuario en un segundo ingreso con el mismo RUT (normalizado)', async () => {
    const first = await loginSimulado({ rut: '12.345.678-5', nombre: 'Ana Soto' })
    const second = await loginSimulado({ rut: '12345678-5', nombre: 'Ana Soto' })
    expect(second.id).toBe(first.id)
    expect(await prisma.usuario.count()).toBe(1)
  })

  it('devuelve null para un usuarioId desconocido', async () => {
    expect(await obtenerUsuario('does-not-exist')).toBeNull()
  })
})
