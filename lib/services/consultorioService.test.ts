import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import {
  listarPorRegion,
  obtenerOCrearCupo,
  verificarDisponibilidad,
  unirseAListaEspera,
} from './consultorioService'
import { crearPostulacion, DoublePostulationError } from './applicationService'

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

  it('guarda los documentos al unirse a la lista de espera', async () => {
    const consultorio = await prisma.consultorio.create({
      data: { nombre: 'CAJ Espera', region: 'Biobío', comuna: 'Concepción', direccion: 'x', horario: 'x', contacto: 'x' },
    })
    consultorioIdsCreados.push(consultorio.id)
    const cupo = await obtenerOCrearCupo(consultorio.id, new Date('2026-09-10'), 0)
    await unirseAListaEspera(cupo.id, testPostulanteId, [
      { tipo: 'CEDULA', nombreArchivo: 'c.pdf', tipoMime: 'application/pdf', tamanioBytes: 2, contenido: new Uint8Array([9, 9]), verificado: true, mensaje: 'ok' },
    ])
    const doc = await prisma.documento.findFirstOrThrow({ where: { postulacion: { cupoId: cupo.id } } })
    expect(doc.tipo).toBe('CEDULA')
    expect(doc.tamanioBytes).toBe(2)
  })

  it('rejects joining a waitlist when the postulante already has an active postulación on a different cupo', async () => {
    // Consultorio/cupo #1: this is where the postulante gets a real, immediate (disponible) postulación.
    const consultorioConCupo = await prisma.consultorio.create({
      data: { nombre: 'CAJ Con Cupo', region: 'Biobío', comuna: 'Concepción', direccion: 'x', horario: 'x', contacto: 'x' },
    })
    // Consultorio/cupo #2: a different cupo with no availability, so the only path in is the waitlist.
    const consultorioSinCupo = await prisma.consultorio.create({
      data: { nombre: 'CAJ Sin Cupo', region: 'Biobío', comuna: 'Concepción', direccion: 'x', horario: 'x', contacto: 'x' },
    })
    consultorioIdsCreados.push(consultorioConCupo.id, consultorioSinCupo.id)

    const cupoConCupo = await obtenerOCrearCupo(consultorioConCupo.id, new Date('2026-09-02'), 1)
    const cupoSinCupo = await obtenerOCrearCupo(consultorioSinCupo.id, new Date('2026-09-03'), 0)

    // testPostulanteId already has an active PENDIENTE postulación via crearPostulacion.
    await crearPostulacion({
      postulanteId: testPostulanteId,
      cupoId: cupoConCupo.id,
      documentos: [
        { tipo: 'SOLICITUD_PRACTICA', nombreArchivo: 'x.pdf', tipoMime: 'application/pdf', tamanioBytes: 3, contenido: new Uint8Array([1, 2, 3]), verificado: true, mensaje: 'ok' },
      ],
    })

    // Attempting to join the waitlist for a different cupo must be rejected: a postulante
    // may never hold two active postulaciones simultaneously, whether via the disponible
    // path, the waitlist path, or one of each.
    await expect(unirseAListaEspera(cupoSinCupo.id, testPostulanteId)).rejects.toBeInstanceOf(
      DoublePostulationError
    )

    // And no waitlist row should have been created as a side effect of the rejected attempt.
    const enEspera = await prisma.postulacion.count({
      where: { cupoId: cupoSinCupo.id, postulanteId: testPostulanteId, enListaEspera: true },
    })
    expect(enEspera).toBe(0)
  })
})
