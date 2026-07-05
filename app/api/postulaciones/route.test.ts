import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'
import { prisma } from '@/lib/db/prisma'
import { createSessionToken } from '@/lib/session'
import { POST } from './route'

const consultorioIdsCreados: string[] = []

async function seedConsultorioConCupo() {
  const consultorio = await prisma.consultorio.create({
    data: { nombre: 'CAJ Test Route', region: 'Biobío', comuna: 'Concepción', direccion: 'Freire 123', horario: 'L-V', contacto: 'test@cajbiobio.cl' },
  })
  consultorioIdsCreados.push(consultorio.id)
  return consultorio
}

function buildForm(consultorioId: string, files: { tipo: string; file: File }[]) {
  const form = new FormData()
  form.append(
    'payload',
    JSON.stringify({
      consultorioId,
      fecha: '2026-08-01',
      cuposTotales: 5,
      personales: { apellido: 'Nueva', fechaNacimiento: '2000-01-01', domicilio: 'Calle 1', comuna: 'Concepción', telefono: '912345678', email: 'ana@example.com' },
      academicos: { universidad: 'UDD', sede: 'Concepción', situacionAcademica: 'EGRESADO', anioEgreso: '2025' },
      documentos: files.map((f) => ({ tipo: f.tipo })),
    }),
  )
  for (const f of files) form.append(`archivo:${f.tipo}`, f.file, f.file.name)
  return form
}

function buildRequest(token: string, form: FormData) {
  return new NextRequest('http://localhost/api/postulaciones', {
    method: 'POST',
    headers: { cookie: `caj_session=${token}` },
    body: form,
  })
}

describe('POST /api/postulaciones (multipart)', () => {
  beforeEach(async () => {
    await prisma.documento.deleteMany()
    await prisma.postulacion.deleteMany()
    await prisma.cupoConsultorio.deleteMany()
    await prisma.postulante.deleteMany()
    await prisma.usuario.deleteMany()
  })

  afterEach(async () => {
    if (consultorioIdsCreados.length > 0) {
      const cupoIds = (await prisma.cupoConsultorio.findMany({ where: { consultorioId: { in: consultorioIdsCreados } }, select: { id: true } })).map((c) => c.id)
      await prisma.documento.deleteMany({ where: { postulacion: { cupoId: { in: cupoIds } } } })
      await prisma.postulacion.deleteMany({ where: { cupoId: { in: cupoIds } } })
      await prisma.cupoConsultorio.deleteMany({ where: { consultorioId: { in: consultorioIdsCreados } } })
      await prisma.consultorio.deleteMany({ where: { id: { in: consultorioIdsCreados } } })
      consultorioIdsCreados.length = 0
    }
  })

  it('crea la postulación y persiste los bytes del documento', async () => {
    const usuario = await prisma.usuario.create({ data: { rut: `rut-${Date.now()}-${Math.random()}`, nombre: 'Ana', rol: 'POSTULANTE' } })
    const consultorio = await seedConsultorioConCupo()
    const token = createSessionToken({ usuarioId: usuario.id, rol: 'POSTULANTE' })
    const file = new File([new Uint8Array([1, 2, 3])], 'solicitud.pdf', { type: 'application/pdf' })

    const res = await POST(buildRequest(token, buildForm(consultorio.id, [{ tipo: 'SOLICITUD_PRACTICA', file }])))
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.postulacion.folio).toMatch(/^CAJB-/)

    const postulante = await prisma.postulante.findFirstOrThrow({ where: { usuarioId: usuario.id } })
    const doc = await prisma.documento.findFirstOrThrow({ where: { postulacion: { postulanteId: postulante.id } } })
    expect(doc.tipoMime).toBe('application/pdf')
    expect(doc.tamanioBytes).toBe(3)
    expect(Buffer.from(doc.contenido).toString('hex')).toBe('010203')
  })

  it('rechaza un archivo con formato no permitido (400)', async () => {
    const usuario = await prisma.usuario.create({ data: { rut: `rut-${Date.now()}-${Math.random()}`, nombre: 'Ana', rol: 'POSTULANTE' } })
    const consultorio = await seedConsultorioConCupo()
    const token = createSessionToken({ usuarioId: usuario.id, rol: 'POSTULANTE' })
    const file = new File([new Uint8Array([1, 2, 3])], 'malo.txt', { type: 'text/plain' })

    const res = await POST(buildRequest(token, buildForm(consultorio.id, [{ tipo: 'SOLICITUD_PRACTICA', file }])))
    expect(res.status).toBe(400)
    expect(await prisma.postulacion.count()).toBe(0)
  })

  it('rechaza un archivo mayor a 5 MB (400)', async () => {
    const usuario = await prisma.usuario.create({ data: { rut: `rut-${Date.now()}-${Math.random()}`, nombre: 'Ana', rol: 'POSTULANTE' } })
    const consultorio = await seedConsultorioConCupo()
    const token = createSessionToken({ usuarioId: usuario.id, rol: 'POSTULANTE' })
    const grande = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'grande.pdf', { type: 'application/pdf' })

    const res = await POST(buildRequest(token, buildForm(consultorio.id, [{ tipo: 'SOLICITUD_PRACTICA', file: grande }])))
    expect(res.status).toBe(400)
  })
})
