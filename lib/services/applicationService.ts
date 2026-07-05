import { prisma } from '@/lib/db/prisma'
import { Prisma } from '@prisma/client'
import type { Postulacion } from '@prisma/client'

export class DoublePostulationError extends Error {
  constructor() {
    super('El postulante ya tiene una postulación activa')
    this.name = 'DoublePostulationError'
  }
}

export class CupoAgotadoError extends Error {
  constructor() {
    super('El cupo ya no tiene lugares disponibles')
    this.name = 'CupoAgotadoError'
  }
}

export function generarFolio(): string {
  const year = new Date().getFullYear()
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  let suffix = ''
  for (let i = 0; i < 6; i++) suffix += chars[Math.floor(Math.random() * chars.length)]
  return `CAJB-${year}-${suffix}`
}

export type DocumentoInput = {
  tipo: string
  nombreArchivo: string
  tipoMime: string
  tamanioBytes: number
  contenido: Uint8Array<ArrayBuffer>
  verificado: boolean
  mensaje: string
}

type CrearPostulacionInput = {
  postulanteId: string
  cupoId: string
  documentos: DocumentoInput[]
}

const MAX_FOLIO_ATTEMPTS = 5

export async function crearPostulacion(input: CrearPostulacionInput): Promise<Postulacion> {
  return prisma.$transaction(
    async (tx) => {
      const activa = await tx.postulacion.findFirst({
        where: {
          postulanteId: input.postulanteId,
          estado: { in: ['PENDIENTE', 'ACEPTADO'] },
        },
      })
      if (activa) throw new DoublePostulationError()

      // Re-check availability inside the same Serializable transaction that creates the
      // postulación and increments cuposOcupados below, so the check-then-act sequence is
      // atomic and two concurrent requests for the last seat can't both succeed (TOCTOU fix).
      const cupo = await tx.cupoConsultorio.findUniqueOrThrow({ where: { id: input.cupoId } })
      if (cupo.cuposOcupados >= cupo.cuposTotales) throw new CupoAgotadoError()

      // Bounded collision guard: regenerate the folio up to MAX_FOLIO_ATTEMPTS times if it
      // already exists. A collision on the very first try is astronomically unlikely; running
      // out of attempts would only happen if the folio space were nearly exhausted, effectively
      // never in practice, but we still fail with a clear error rather than an unhandled
      // unique-constraint violation.
      let folio = generarFolio()
      let attempts = 1
      while (await tx.postulacion.findUnique({ where: { folio } })) {
        if (attempts >= MAX_FOLIO_ATTEMPTS) {
          throw new Error(`No se pudo generar un folio único tras ${MAX_FOLIO_ATTEMPTS} intentos`)
        }
        folio = generarFolio()
        attempts++
      }

      const postulacion = await tx.postulacion.create({
        data: {
          folio,
          postulanteId: input.postulanteId,
          cupoId: input.cupoId,
          documentos: { create: input.documentos },
        },
      })

      await tx.cupoConsultorio.update({
        where: { id: input.cupoId },
        data: { cuposOcupados: { increment: 1 } },
      })

      return postulacion
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
  )
}

export async function obtenerPorFolio(folio: string): Promise<
  | (Postulacion & {
      documentos: { id: string; tipo: string; verificado: boolean; mensaje: string }[]
      cupo: { fecha: Date; consultorio: { nombre: string; region: string; direccion: string } }
    })
  | null
> {
  return prisma.postulacion.findUnique({
    where: { folio },
    include: {
      documentos: { select: { id: true, tipo: true, verificado: true, mensaje: true } },
      cupo: { include: { consultorio: true } },
    },
  })
}
