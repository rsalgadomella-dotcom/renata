import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'
import { prisma } from '@/lib/db/prisma'
import { createSessionToken } from '@/lib/session'
import { POST } from './route'

const consultorioIdsCreados: string[] = []

async function seedConsultorioConCupo() {
  const consultorio = await prisma.consultorio.create({
    data: {
      nombre: 'CAJ Test Route',
      region: 'Biobío',
      comuna: 'Concepción',
      direccion: 'Freire 123',
      horario: 'Lunes a viernes',
      contacto: 'test@cajbiobio.cl',
    },
  })
  consultorioIdsCreados.push(consultorio.id)
  return consultorio
}

function buildRequest(token: string, body: unknown) {
  return new NextRequest('http://localhost/api/postulaciones', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      cookie: `caj_session=${token}`,
    },
    body: JSON.stringify(body),
  })
}

describe('POST /api/postulaciones', () => {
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

  it('creates the Postulante from wizard antecedentes on first submit, with no pre-existing Postulante row', async () => {
    // Real, brand-new Usuario — deliberately has NO Postulante row yet, simulating a
    // first-time real login through the actual wizard flow (the exact gap this fix closes).
    const usuario = await prisma.usuario.create({
      data: { rut: `rut-nuevo-${Date.now()}-${Math.random()}`, nombre: 'Ana Nueva', rol: 'POSTULANTE' },
    })
    expect(await prisma.postulante.findUnique({ where: { usuarioId: usuario.id } })).toBeNull()

    const consultorio = await seedConsultorioConCupo()
    const token = createSessionToken({ usuarioId: usuario.id, rol: 'POSTULANTE' })

    const body = {
      consultorioId: consultorio.id,
      fecha: '2026-08-01',
      cuposTotales: 5,
      personales: {
        apellido: 'Nueva',
        fechaNacimiento: '2000-01-01',
        domicilio: 'Calle Falsa 123',
        comuna: 'Concepción',
        telefono: '912345678',
        email: 'ana.nueva@example.com',
      },
      academicos: {
        universidad: 'UDD',
        sede: 'Concepción',
        situacionAcademica: 'EGRESADO',
        anioEgreso: '2025',
      },
      documentos: [{ tipo: 'SOLICITUD_PRACTICA', urlArchivo: 'x.pdf', verificado: true, mensaje: 'ok' }],
    }

    const res = await POST(buildRequest(token, body))
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.postulacion.folio).toMatch(/^CAJB-/)

    const postulante = await prisma.postulante.findUnique({ where: { usuarioId: usuario.id } })
    expect(postulante).not.toBeNull()
    expect(postulante?.apellido).toBe('Nueva')
    expect(postulante?.domicilio).toBe('Calle Falsa 123')
    expect(postulante?.comuna).toBe('Concepción')
    expect(postulante?.telefono).toBe('912345678')
    expect(postulante?.email).toBe('ana.nueva@example.com')
    expect(postulante?.universidad).toBe('UDD')
    expect(postulante?.sede).toBe('Concepción')
    expect(postulante?.situacionAcademica).toBe('EGRESADO')
    expect(postulante?.anioEgreso).toBe(2025)
    expect(postulante?.fechaNacimiento.toISOString().slice(0, 10)).toBe('2000-01-01')

    const postulacion = await prisma.postulacion.findFirst({ where: { postulanteId: postulante!.id } })
    expect(postulacion).not.toBeNull()
    expect(postulacion?.folio).toBe(data.postulacion.folio)
  })

  it('updates an existing Postulante with corrected antecedentes on resubmit', async () => {
    const usuario = await prisma.usuario.create({
      data: { rut: `rut-existente-${Date.now()}-${Math.random()}`, nombre: 'Ana Vieja', rol: 'POSTULANTE' },
    })
    await prisma.postulante.create({
      data: {
        usuarioId: usuario.id,
        apellido: 'Antiguo',
        fechaNacimiento: new Date('1999-05-05'),
        domicilio: 'Direccion Vieja',
        comuna: 'Talcahuano',
        telefono: '900000000',
        email: 'vieja@example.com',
        universidad: 'UdeC',
        sede: 'Talcahuano',
        situacionAcademica: 'LICENCIADO',
        anioEgreso: 2020,
      },
    })

    const consultorio = await seedConsultorioConCupo()
    const token = createSessionToken({ usuarioId: usuario.id, rol: 'POSTULANTE' })

    const body = {
      consultorioId: consultorio.id,
      fecha: '2026-08-02',
      cuposTotales: 5,
      personales: {
        apellido: 'Corregido',
        fechaNacimiento: '2000-01-01',
        domicilio: 'Direccion Nueva',
        comuna: 'Concepción',
        telefono: '912345678',
        email: 'corregido@example.com',
      },
      academicos: {
        universidad: 'UDD',
        sede: 'Concepción',
        situacionAcademica: 'EGRESADO',
        anioEgreso: '',
      },
      documentos: [{ tipo: 'SOLICITUD_PRACTICA', urlArchivo: 'y.pdf', verificado: true, mensaje: 'ok' }],
    }

    const res = await POST(buildRequest(token, body))
    expect(res.status).toBe(200)

    const postulante = await prisma.postulante.findUnique({ where: { usuarioId: usuario.id } })
    expect(postulante?.apellido).toBe('Corregido')
    expect(postulante?.domicilio).toBe('Direccion Nueva')
    expect(postulante?.situacionAcademica).toBe('EGRESADO')
    expect(postulante?.anioEgreso).toBeNull()
  })
})
