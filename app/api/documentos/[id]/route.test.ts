import { describe, it, expect, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { prisma } from '@/lib/db/prisma'
import { createSessionToken } from '@/lib/session'
import { GET } from './route'

const consultorioIdsCreados: string[] = []

async function seedDocumento() {
  const usuario = await prisma.usuario.create({
    data: { rut: `rut-${Date.now()}-${Math.random()}`, nombre: 'Dueño', rol: 'POSTULANTE' },
  })
  const postulante = await prisma.postulante.create({
    data: {
      usuarioId: usuario.id, apellido: 'X', fechaNacimiento: new Date('2000-01-01'),
      domicilio: 'x', comuna: 'Concepción', telefono: '9', email: 'x@x.cl',
      universidad: 'U', sede: 'S', situacionAcademica: 'EGRESADO',
    },
  })
  const consultorio = await prisma.consultorio.create({
    data: { nombre: 'CAJ Doc', region: 'Biobío', comuna: 'Concepción', direccion: 'x', horario: 'x', contacto: 'x' },
  })
  consultorioIdsCreados.push(consultorio.id)
  const cupo = await prisma.cupoConsultorio.create({
    data: { consultorioId: consultorio.id, fecha: new Date('2026-08-01'), cuposTotales: 5 },
  })
  const postulacion = await prisma.postulacion.create({
    data: { folio: `CAJB-2026-${Math.random().toString(36).slice(2, 8).toUpperCase()}`, postulanteId: postulante.id, cupoId: cupo.id },
  })
  const documento = await prisma.documento.create({
    data: {
      postulacionId: postulacion.id, tipo: 'CEDULA', nombreArchivo: 'c.pdf',
      tipoMime: 'application/pdf', tamanioBytes: 3, contenido: new Uint8Array([1, 2, 3]),
      verificado: true, mensaje: 'ok',
    },
  })
  return { usuarioId: usuario.id, documentoId: documento.id }
}

function req(token?: string) {
  return new NextRequest('http://localhost/api/documentos/x', {
    headers: token ? { cookie: `caj_session=${token}` } : {},
  })
}

describe('GET /api/documentos/[id]', () => {
  beforeEach(async () => {
    await prisma.documento.deleteMany()
    await prisma.postulacion.deleteMany()
    await prisma.cupoConsultorio.deleteMany()
    await prisma.postulante.deleteMany()
    await prisma.usuario.deleteMany()
  })

  it('401 sin sesión', async () => {
    const { documentoId } = await seedDocumento()
    const res = await GET(req(), { params: { id: documentoId } })
    expect(res.status).toBe(401)
  })

  it('200 y Content-Type para el ENCARGADO', async () => {
    const { documentoId } = await seedDocumento()
    const token = createSessionToken({ usuarioId: 'enc', rol: 'ENCARGADO' })
    const res = await GET(req(token), { params: { id: documentoId } })
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('application/pdf')
  })

  it('200 para el POSTULANTE dueño', async () => {
    const { usuarioId, documentoId } = await seedDocumento()
    const token = createSessionToken({ usuarioId, rol: 'POSTULANTE' })
    const res = await GET(req(token), { params: { id: documentoId } })
    expect(res.status).toBe(200)
  })

  it('403 para un POSTULANTE ajeno', async () => {
    const { documentoId } = await seedDocumento()
    const token = createSessionToken({ usuarioId: 'ajeno', rol: 'POSTULANTE' })
    const res = await GET(req(token), { params: { id: documentoId } })
    expect(res.status).toBe(403)
  })

  it('404 para id inexistente', async () => {
    const token = createSessionToken({ usuarioId: 'enc', rol: 'ENCARGADO' })
    const res = await GET(req(token), { params: { id: 'no-existe' } })
    expect(res.status).toBe(404)
  })
})
