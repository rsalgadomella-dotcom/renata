import { describe, it, expect, beforeEach } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { obtenerDocumentoAutorizado } from './documentoService'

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

describe('documentoService', () => {
  beforeEach(async () => {
    await prisma.documento.deleteMany()
    await prisma.postulacion.deleteMany()
    await prisma.cupoConsultorio.deleteMany()
    await prisma.postulante.deleteMany()
    await prisma.usuario.deleteMany()
  })

  it('permite al ENCARGADO descargar cualquier documento', async () => {
    const { documentoId } = await seedDocumento()
    const r = await obtenerDocumentoAutorizado(documentoId, { usuarioId: 'otro', rol: 'ENCARGADO', exp: Date.now() + 1000 })
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.documento.tipoMime).toBe('application/pdf')
  })

  it('permite al POSTULANTE dueño descargar su documento', async () => {
    const { usuarioId, documentoId } = await seedDocumento()
    const r = await obtenerDocumentoAutorizado(documentoId, { usuarioId, rol: 'POSTULANTE', exp: Date.now() + 1000 })
    expect(r.ok).toBe(true)
  })

  it('rechaza (403) a un POSTULANTE que no es dueño', async () => {
    const { documentoId } = await seedDocumento()
    const r = await obtenerDocumentoAutorizado(documentoId, { usuarioId: 'ajeno', rol: 'POSTULANTE', exp: Date.now() + 1000 })
    expect(r).toEqual({ ok: false, status: 403 })
  })

  it('devuelve 404 para un id inexistente', async () => {
    const r = await obtenerDocumentoAutorizado('no-existe', { usuarioId: 'x', rol: 'ENCARGADO', exp: Date.now() + 1000 })
    expect(r).toEqual({ ok: false, status: 404 })
  })
})
