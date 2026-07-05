import { prisma } from '@/lib/db/prisma'
import type { EstadoPostulacion, Postulacion } from '@prisma/client'

export type FiltrosPostulaciones = {
  region?: string
  consultorioId?: string
  estado?: EstadoPostulacion
  q?: string
}

export async function listarPostulaciones(filtros: FiltrosPostulaciones) {
  return prisma.postulacion.findMany({
    where: {
      estado: filtros.estado,
      cupo: {
        consultorioId: filtros.consultorioId,
        consultorio: filtros.region ? { region: filtros.region } : undefined,
      },
      ...(filtros.q
        ? {
            OR: [
              { folio: { contains: filtros.q, mode: 'insensitive' } },
              { postulante: { apellido: { contains: filtros.q, mode: 'insensitive' } } },
              { postulante: { usuario: { nombre: { contains: filtros.q, mode: 'insensitive' } } } },
            ],
          }
        : {}),
    },
    include: {
      postulante: { include: { usuario: true } },
      cupo: { include: { consultorio: true } },
      documentos: { select: { id: true, tipo: true, verificado: true, mensaje: true } },
    },
    orderBy: { createdAt: 'desc' },
  })
}

export type PostulacionConDetalle = Awaited<ReturnType<typeof listarPostulaciones>>[number]

export class ValidacionEncargadoError extends Error {}
export class PostulacionNoEncontradaError extends Error {}

export type CambiosPostulacion = {
  estado?: EstadoPostulacion
  motivoRechazo?: string
  inicioFecha?: Date
  inicioHora?: string
  inicioLugar?: string
  observaciones?: string
}

export async function actualizarPostulacion(id: string, cambios: CambiosPostulacion): Promise<Postulacion> {
  const existente = await prisma.postulacion.findUnique({ where: { id } })
  if (!existente) throw new PostulacionNoEncontradaError()

  if (cambios.estado === 'RECHAZADO' && !cambios.motivoRechazo) {
    throw new ValidacionEncargadoError('motivoRechazo es requerido para rechazar')
  }
  if (cambios.estado === 'ACEPTADO' && (!cambios.inicioFecha || !cambios.inicioHora || !cambios.inicioLugar)) {
    throw new ValidacionEncargadoError('inicioFecha, inicioHora e inicioLugar son requeridos para aceptar')
  }

  return prisma.postulacion.update({
    where: { id },
    data: {
      ...cambios,
      ...(cambios.estado ? { decididoAt: new Date() } : {}),
    },
  })
}
