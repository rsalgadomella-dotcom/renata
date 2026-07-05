import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import {
  listarPorRegion,
  obtenerOCrearCupo,
  verificarDisponibilidad,
  unirseAListaEspera,
} from './consultorioService'

describe('consultorioService', () => {
  let testPostulanteId: string
  const consultorioIdsCreados: string[] = []

  beforeEach(async () => {
    await prisma.documento.deleteMany()
    await prisma.postulacion.deleteMany()
    await prisma.cupoConsultorio.deleteMany()
    await prisma.postulante.deleteMany()
    await prisma.usuario.deleteMany()

    const usuario = await prisma.usuario.create({
      data: { rut: `test-${Date.now()}-${Math.random()}`, nombre: 'Test', rol: 'POSTULANTE' },
    })
    const postulante = await prisma.postulante.create({
      data: {
        usuarioId: usuario.id,
        apellido: 'Test',
        fechaNacimiento: new Date('2000-01-01'),
        domicilio: 'Calle Falsa 123',
        comuna: 'Concepción',
        telefono: '912345678',
        email: 'test@test.com',
        universidad: 'Test',
        sede: 'Test',
        situacionAcademica: 'Test',
      },
    })
    testPostulanteId = postulante.id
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
  })

  it('lists only consultorios in the given region', async () => {
    const concepcion = await prisma.consultorio.create({
      data: { nombre: 'CAJ Concepción', region: 'Biobío', comuna: 'Concepción', direccion: 'x', horario: 'x', contacto: 'x' },
    })
    const temuco = await prisma.consultorio.create({
      data: { nombre: 'CAJ Temuco', region: 'La Araucanía', comuna: 'Temuco', direccion: 'x', horario: 'x', contacto: 'x' },
    })
    consultorioIdsCreados.push(concepcion.id, temuco.id)
    const results = await listarPorRegion('Biobío')
    const resultado = results.find((r) => r.id === concepcion.id)
    expect(resultado?.nombre).toBe('CAJ Concepción')
    expect(results.some((r) => r.id === temuco.id)).toBe(false)
  })

  it('reports availability when cupos remain', async () => {
    const consultorio = await prisma.consultorio.create({
      data: { nombre: 'CAJ Test', region: 'Biobío', comuna: 'Concepción', direccion: 'x', horario: 'x', contacto: 'x' },
    })
    consultorioIdsCreados.push(consultorio.id)
    const cupo = await obtenerOCrearCupo(consultorio.id, new Date('2026-09-01'), 2)
    const disponibilidad = await verificarDisponibilidad(cupo.id)
    expect(disponibilidad).toEqual({ disponible: true, cuposLibres: 2 })
  })

  it('reports no availability once cupos are exhausted, and assigns lista de espera position', async () => {
    const consultorio = await prisma.consultorio.create({
      data: { nombre: 'CAJ Test', region: 'Biobío', comuna: 'Concepción', direccion: 'x', horario: 'x', contacto: 'x' },
    })
    consultorioIdsCreados.push(consultorio.id)
    const cupo = await obtenerOCrearCupo(consultorio.id, new Date('2026-09-01'), 0)
    const disponibilidad = await verificarDisponibilidad(cupo.id)
    expect(disponibilidad).toEqual({ disponible: false, cuposLibres: 0 })

    const usuario1 = await prisma.usuario.create({
      data: { rut: `test-${Date.now()}-1`, nombre: 'Test1', rol: 'POSTULANTE' },
    })
    const postulante1 = await prisma.postulante.create({
      data: {
        usuarioId: usuario1.id,
        apellido: 'Test1',
        fechaNacimiento: new Date('2000-01-01'),
        domicilio: 'Calle',
        comuna: 'Concepción',
        telefono: '912345678',
        email: 'test1@test.com',
        universidad: 'Test',
        sede: 'Test',
        situacionAcademica: 'Test',
      },
    })

    const usuario2 = await prisma.usuario.create({
      data: { rut: `test-${Date.now()}-2`, nombre: 'Test2', rol: 'POSTULANTE' },
    })
    const postulante2 = await prisma.postulante.create({
      data: {
        usuarioId: usuario2.id,
        apellido: 'Test2',
        fechaNacimiento: new Date('2000-01-01'),
        domicilio: 'Calle',
        comuna: 'Concepción',
        telefono: '912345678',
        email: 'test2@test.com',
        universidad: 'Test',
        sede: 'Test',
        situacionAcademica: 'Test',
      },
    })

    const primero = await unirseAListaEspera(cupo.id, postulante1.id)
    const segundo = await unirseAListaEspera(cupo.id, postulante2.id)
    expect(primero.posicion).toBe(1)
    expect(segundo.posicion).toBe(2)
  })
})
