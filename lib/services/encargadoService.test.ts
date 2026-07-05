import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import {
  listarPostulaciones,
  actualizarPostulacion,
  ValidacionEncargadoError,
  PostulacionNoEncontradaError,
} from './encargadoService'

const consultorioIdsCreados: string[] = []

async function seedPostulacion(overrides: { region?: string; estado?: 'PENDIENTE' | 'ACEPTADO' | 'RECHAZADO'; apellido?: string; nombre?: string } = {}) {
  const usuario = await prisma.usuario.create({
    data: { rut: `rut-${Date.now()}-${Math.random()}`, nombre: overrides.nombre ?? 'Ana', rol: 'POSTULANTE' },
  })
  const postulante = await prisma.postulante.create({
    data: {
      usuarioId: usuario.id,
      apellido: overrides.apellido ?? 'Soto',
      fechaNacimiento: new Date('2000-01-01'),
      domicilio: 'Calle Falsa 123',
      comuna: 'Concepción',
      telefono: '912345678',
      email: 'ana@example.com',
      universidad: 'UDD',
      sede: 'Concepción',
      situacionAcademica: 'EGRESADO',
    },
  })
  const consultorio = await prisma.consultorio.create({
    data: {
      nombre: 'CAJ Test', region: overrides.region ?? 'Biobío', comuna: 'Concepción',
      direccion: 'x', horario: 'x', contacto: 'x',
    },
  })
  consultorioIdsCreados.push(consultorio.id)
  const cupo = await prisma.cupoConsultorio.create({
    data: { consultorioId: consultorio.id, fecha: new Date('2026-08-01'), cuposTotales: 5 },
  })
  const postulacion = await prisma.postulacion.create({
    data: {
      folio: `CAJB-2026-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      postulanteId: postulante.id,
      cupoId: cupo.id,
      estado: overrides.estado ?? 'PENDIENTE',
    },
  })
  return { postulacion, postulante, consultorio, cupo }
}

describe('encargadoService', () => {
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

  it('lists postulaciones filtered by region', async () => {
    const { postulacion: p1 } = await seedPostulacion({ region: 'Biobío' })
    const { postulacion: p2 } = await seedPostulacion({ region: 'Aysén' })
    const results = await listarPostulaciones({ region: 'Biobío' })
    expect(results.some((r) => r.id === p1.id)).toBe(true)
    expect(results.some((r) => r.id === p2.id)).toBe(false)
  })

  it('lists postulaciones filtered by estado', async () => {
    const { postulacion: pendiente } = await seedPostulacion({ estado: 'PENDIENTE' })
    const { postulacion: aceptada } = await seedPostulacion({ estado: 'ACEPTADO' })
    const results = await listarPostulaciones({ estado: 'ACEPTADO' })
    expect(results.some((r) => r.id === aceptada.id)).toBe(true)
    expect(results.some((r) => r.id === pendiente.id)).toBe(false)
  })

  it('searches by postulante apellido (case-insensitive)', async () => {
    const { postulacion } = await seedPostulacion({ apellido: 'Contreras' })
    const results = await listarPostulaciones({ q: 'contreras' })
    expect(results.some((r) => r.id === postulacion.id)).toBe(true)
  })

  it('searches by folio', async () => {
    const { postulacion } = await seedPostulacion({})
    const results = await listarPostulaciones({ q: postulacion.folio })
    expect(results.map((r) => r.id)).toContain(postulacion.id)
  })

  it('includes postulante, cupo.consultorio, and documentos', async () => {
    const { postulacion } = await seedPostulacion({})
    const results = await listarPostulaciones({})
    const found = results.find((r) => r.id === postulacion.id)
    expect(found?.postulante).toBeDefined()
    expect(found?.cupo.consultorio).toBeDefined()
    expect(found?.documentos).toEqual([])
  })

  it('rejects a postulación with a motivo, requiring motivoRechazo', async () => {
    const { postulacion } = await seedPostulacion({})
    const updated = await actualizarPostulacion(postulacion.id, {
      estado: 'RECHAZADO',
      motivoRechazo: 'Documentos incompletos',
    })
    expect(updated.estado).toBe('RECHAZADO')
    expect(updated.motivoRechazo).toBe('Documentos incompletos')
  })

  it('throws ValidacionEncargadoError when rejecting without motivoRechazo', async () => {
    const { postulacion } = await seedPostulacion({})
    await expect(actualizarPostulacion(postulacion.id, { estado: 'RECHAZADO' })).rejects.toBeInstanceOf(
      ValidacionEncargadoError
    )
  })

  it('accepts a postulación with inicio fields, requiring all three', async () => {
    const { postulacion } = await seedPostulacion({})
    const updated = await actualizarPostulacion(postulacion.id, {
      estado: 'ACEPTADO',
      inicioFecha: new Date('2026-09-01'),
      inicioHora: '09:00',
      inicioLugar: 'CAJ Concepción',
    })
    expect(updated.estado).toBe('ACEPTADO')
    expect(updated.inicioLugar).toBe('CAJ Concepción')
  })

  it('throws ValidacionEncargadoError when accepting without inicio fields', async () => {
    const { postulacion } = await seedPostulacion({})
    await expect(actualizarPostulacion(postulacion.id, { estado: 'ACEPTADO' })).rejects.toBeInstanceOf(
      ValidacionEncargadoError
    )
  })

  it('saves observaciones without requiring an estado change', async () => {
    const { postulacion } = await seedPostulacion({})
    const updated = await actualizarPostulacion(postulacion.id, { observaciones: 'Revisar certificado' })
    expect(updated.observaciones).toBe('Revisar certificado')
    expect(updated.estado).toBe('PENDIENTE')
  })

  it('throws PostulacionNoEncontradaError for an unknown id', async () => {
    await expect(actualizarPostulacion('does-not-exist', { observaciones: 'x' })).rejects.toBeInstanceOf(
      PostulacionNoEncontradaError
    )
  })
})
