import { describe, it, expect, beforeEach } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import {
  generarFolio,
  crearPostulacion,
  obtenerPorFolio,
  DoublePostulationError,
} from './applicationService'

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
    await prisma.consultorio.deleteMany()
    await prisma.postulante.deleteMany()
    await prisma.usuario.deleteMany()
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
      documentos: [{ tipo: 'SOLICITUD_PRACTICA', urlArchivo: 'x.pdf', verificado: true, mensaje: 'ok' }],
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
      documentos: [{ tipo: 'SOLICITUD_PRACTICA', urlArchivo: 'x.pdf', verificado: true, mensaje: 'ok' }],
    })
    await expect(
      crearPostulacion({
        postulanteId: postulante.id,
        cupoId: cupo.id,
        documentos: [{ tipo: 'SOLICITUD_PRACTICA', urlArchivo: 'y.pdf', verificado: true, mensaje: 'ok' }],
      })
    ).rejects.toBeInstanceOf(DoublePostulationError)
  })

  it('returns null for an unknown folio', async () => {
    expect(await obtenerPorFolio('CAJB-2026-000000')).toBeNull()
  })
})
