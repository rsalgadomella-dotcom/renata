import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import {
  generarFolio,
  crearPostulacion,
  obtenerPorFolio,
  DoublePostulationError,
  CupoAgotadoError,
} from './applicationService'

const consultorioIdsCreados: string[] = []

const docInput = () => ({
  tipo: 'SOLICITUD_PRACTICA',
  nombreArchivo: 'x.pdf',
  tipoMime: 'application/pdf',
  tamanioBytes: 3,
  contenido: new Uint8Array([1, 2, 3]),
  verificado: true,
  mensaje: 'ok',
})

async function seedPostulanteConCupo() {
  const usuario = await prisma.usuario.create({
    data: { rut: `rut-${Date.now()}-${Math.random()}`, nombre: 'Test', rol: 'POSTULANTE' },
  })
  const postulante = await prisma.postulante.create({
    data: {
      usuarioId: usuario.id,
      apellido: 'Soto',
      fechaNacimiento: new Date('2000-01-01'),
      domicilio: 'Calle Falsa 123',
      comuna: 'Concepción',
      telefono: '912345678',
      email: 'ana@example.com',
      universidad: 'UDD',
      sede: 'Concepción',
      situacionAcademica: 'EGRESADO',
      anioEgreso: 2025,
    },
  })
  const consultorio = await prisma.consultorio.create({
    data: {
      nombre: 'CAJ Test',
      region: 'Biobío',
      comuna: 'Concepción',
      direccion: 'Freire 123',
      horario: 'Lunes a viernes',
      contacto: 'test@cajbiobio.cl',
    },
  })
  consultorioIdsCreados.push(consultorio.id)
  const cupo = await prisma.cupoConsultorio.create({
    data: { consultorioId: consultorio.id, fecha: new Date('2026-08-01'), cuposTotales: 1 },
  })
  return { postulante, cupo }
}

describe('applicationService', () => {
  beforeEach(async () => {
    await prisma.documento.deleteMany()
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
  })

  it('generates a folio matching CAJB-YYYY-XXXXXX', () => {
    const folio = generarFolio()
    expect(folio).toMatch(/^CAJB-\d{4}-[A-Z0-9]{6}$/)
  })

  it('creates a postulación with folio and PENDIENTE state', async () => {
    const { postulante, cupo } = await seedPostulanteConCupo()
    const postulacion = await crearPostulacion({
      postulanteId: postulante.id,
      cupoId: cupo.id,
      documentos: [docInput()],
    })
    expect(postulacion.estado).toBe('PENDIENTE')
    expect(postulacion.folio).toMatch(/^CAJB-/)

    const found = await obtenerPorFolio(postulacion.folio)
    expect(found?.id).toBe(postulacion.id)
  })

  it('rejects a second postulación while one is PENDIENTE', async () => {
    const { postulante, cupo } = await seedPostulanteConCupo()
    await crearPostulacion({
      postulanteId: postulante.id,
      cupoId: cupo.id,
      documentos: [docInput()],
    })
    await expect(
      crearPostulacion({
        postulanteId: postulante.id,
        cupoId: cupo.id,
        documentos: [docInput()],
      })
    ).rejects.toBeInstanceOf(DoublePostulationError)
  })

  it('returns null for an unknown folio', async () => {
    expect(await obtenerPorFolio('CAJB-2026-000000')).toBeNull()
  })

  it('increments cuposOcupados atomically when creating a postulación', async () => {
    const { postulante, cupo } = await seedPostulanteConCupo()
    expect(cupo.cuposOcupados).toBe(0)
    await crearPostulacion({
      postulanteId: postulante.id,
      cupoId: cupo.id,
      documentos: [docInput()],
    })
    const cupoActualizado = await prisma.cupoConsultorio.findUniqueOrThrow({ where: { id: cupo.id } })
    expect(cupoActualizado.cuposOcupados).toBe(1)
  })

  it('throws CupoAgotadoError when cuposOcupados already equals cuposTotales', async () => {
    const { postulante, cupo } = await seedPostulanteConCupo()
    // Simulate the cupo having just filled up (e.g. a concurrent request won the race) by
    // setting cuposOcupados to cuposTotales directly, using real Postgres rows.
    await prisma.cupoConsultorio.update({
      where: { id: cupo.id },
      data: { cuposOcupados: cupo.cuposTotales },
    })

    await expect(
      crearPostulacion({
        postulanteId: postulante.id,
        cupoId: cupo.id,
        documentos: [docInput()],
      })
    ).rejects.toBeInstanceOf(CupoAgotadoError)

    // No postulación should have been created as a side effect of the rejected attempt.
    const count = await prisma.postulacion.count({ where: { postulanteId: postulante.id } })
    expect(count).toBe(0)
  })

  it('persiste el contenido real del documento', async () => {
    const { postulante, cupo } = await seedPostulanteConCupo()
    await crearPostulacion({ postulanteId: postulante.id, cupoId: cupo.id, documentos: [docInput()] })
    const doc = await prisma.documento.findFirstOrThrow({ where: { postulacion: { postulanteId: postulante.id } } })
    expect(doc.tipoMime).toBe('application/pdf')
    expect(doc.tamanioBytes).toBe(3)
    expect(Buffer.from(doc.contenido).toString('hex')).toBe('010203')
  })
})
