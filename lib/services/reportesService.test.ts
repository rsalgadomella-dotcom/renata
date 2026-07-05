import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { obtenerKPIs, obtenerVolumenPorRegion, obtenerVolumenPorMes } from './reportesService'

const consultorioIdsCreados: string[] = []

async function seedPostulacion(overrides: {
  region?: string
  estado?: 'PENDIENTE' | 'ACEPTADO' | 'RECHAZADO'
  enListaEspera?: boolean
} = {}) {
  const usuario = await prisma.usuario.create({
    data: { rut: `rut-${Date.now()}-${Math.random()}`, nombre: 'Test', rol: 'POSTULANTE' },
  })
  const postulante = await prisma.postulante.create({
    data: {
      usuarioId: usuario.id,
      apellido: 'Test',
      fechaNacimiento: new Date('2000-01-01'),
      domicilio: 'x',
      comuna: 'Concepción',
      telefono: '912345678',
      email: 'test@test.com',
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
  return prisma.postulacion.create({
    data: {
      folio: `CAJB-2026-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      postulanteId: postulante.id,
      cupoId: cupo.id,
      estado: overrides.estado ?? 'PENDIENTE',
      enListaEspera: overrides.enListaEspera ?? false,
    },
  })
}

describe('reportesService', () => {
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

  it('computes KPIs correctly across estados and lista de espera', async () => {
    await seedPostulacion({ estado: 'PENDIENTE' })
    await seedPostulacion({ estado: 'ACEPTADO' })
    await seedPostulacion({ estado: 'RECHAZADO' })
    await seedPostulacion({ estado: 'PENDIENTE', enListaEspera: true })
    const kpis = await obtenerKPIs()
    expect(kpis.total).toBe(4)
    expect(kpis.pendientes).toBe(2)
    expect(kpis.aceptadas).toBe(1)
    expect(kpis.rechazadas).toBe(1)
    expect(kpis.enListaEspera).toBe(1)
    expect(kpis.tasaAprobacion).toBe(50)
  })

  it('returns tasaAprobacion 0 when no decisions have been made yet', async () => {
    await seedPostulacion({ estado: 'PENDIENTE' })
    const kpis = await obtenerKPIs()
    expect(kpis.tasaAprobacion).toBe(0)
  })

  it('returns all 6 regions with correct counts, including zero-count regions', async () => {
    await seedPostulacion({ region: 'Biobío' })
    await seedPostulacion({ region: 'Biobío' })
    await seedPostulacion({ region: 'Aysén' })
    const volumen = await obtenerVolumenPorRegion()
    expect(volumen).toEqual([
      { region: 'Biobío', total: 2 },
      { region: 'Ñuble', total: 0 },
      { region: 'La Araucanía', total: 0 },
      { region: 'Los Ríos', total: 0 },
      { region: 'Los Lagos', total: 0 },
      { region: 'Aysén', total: 1 },
    ])
  })

  it('groups volumen por mes by createdAt month, sorted ascending', async () => {
    const p = await seedPostulacion({})
    const volumen = await obtenerVolumenPorMes()
    const mesEsperado = p.createdAt.toISOString().slice(0, 7)
    expect(volumen).toEqual([{ mes: mesEsperado, total: 1 }])
  })
})
