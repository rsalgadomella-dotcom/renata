import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { createSessionToken } from '@/lib/session'
import { resolvePostulacionAccess } from './guard'

describe('resolvePostulacionAccess', () => {
  const consultorioIdsCreados: string[] = []

  beforeEach(async () => {
    await prisma.postulacion.deleteMany()
    await prisma.cupoConsultorio.deleteMany()
    await prisma.postulante.deleteMany()
    await prisma.usuario.deleteMany()
  })

  afterEach(async () => {
    if (consultorioIdsCreados.length > 0) {
      const cupoIds = (
        await prisma.cupoConsultorio.findMany({
          where: { consultorioId: { in: consultorioIdsCreados } },
          select: { id: true },
        })
      ).map((c) => c.id)
      await prisma.documento.deleteMany({ where: { postulacion: { cupoId: { in: cupoIds } } } })
      await prisma.postulacion.deleteMany({ where: { cupoId: { in: cupoIds } } })
      await prisma.cupoConsultorio.deleteMany({ where: { consultorioId: { in: consultorioIdsCreados } } })
      await prisma.consultorio.deleteMany({ where: { id: { in: consultorioIdsCreados } } })
      consultorioIdsCreados.length = 0
    }
    await prisma.postulacion.deleteMany()
    await prisma.cupoConsultorio.deleteMany()
    await prisma.postulante.deleteMany()
    await prisma.usuario.deleteMany()
  })

  it('redirects to /login when there is no session cookie', async () => {
    const result = await resolvePostulacionAccess(undefined)
    expect(result).toEqual({ ok: false, redirectTo: '/login' })
  })

  it('redirects to /login when the token is invalid', async () => {
    const result = await resolvePostulacionAccess('garbage')
    expect(result).toEqual({ ok: false, redirectTo: '/login' })
  })

  it('allows access for a postulante with no active postulación', async () => {
    const usuario = await prisma.usuario.create({
      data: { rut: 'r1', nombre: 'Ana', rol: 'POSTULANTE' },
    })
    const token = createSessionToken({ usuarioId: usuario.id, rol: 'POSTULANTE' })
    const result = await resolvePostulacionAccess(token)
    expect(result).toEqual({ ok: true })
  })

  it('redirects to /seguimiento/[folio] when a postulación is already PENDIENTE', async () => {
    const usuario = await prisma.usuario.create({
      data: { rut: 'r2', nombre: 'Ana', rol: 'POSTULANTE' },
    })
    const postulante = await prisma.postulante.create({
      data: {
        usuarioId: usuario.id, apellido: 'Soto', fechaNacimiento: new Date('2000-01-01'),
        domicilio: 'x', comuna: 'x', telefono: 'x', email: 'x', universidad: 'x', sede: 'x',
        situacionAcademica: 'EGRESADO',
      },
    })
    const consultorio = await prisma.consultorio.create({
      data: { nombre: 'x', region: 'Biobío', comuna: 'x', direccion: 'x', horario: 'x', contacto: 'x' },
    })
    consultorioIdsCreados.push(consultorio.id)
    const cupo = await prisma.cupoConsultorio.create({
      data: { consultorioId: consultorio.id, fecha: new Date('2026-08-01'), cuposTotales: 1 },
    })
    await prisma.postulacion.create({
      data: { folio: 'CAJB-2026-AAAAAA', postulanteId: postulante.id, cupoId: cupo.id },
    })

    const token = createSessionToken({ usuarioId: usuario.id, rol: 'POSTULANTE' })
    const result = await resolvePostulacionAccess(token)
    expect(result).toEqual({ ok: false, redirectTo: '/seguimiento/CAJB-2026-AAAAAA' })
  })
})
