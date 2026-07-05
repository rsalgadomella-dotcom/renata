import { prisma } from '@/lib/db/prisma'
import { Prisma } from '@prisma/client'
import type { Postulacion } from '@prisma/client'

export class DoublePostulationError extends Error {
  constructor() {
    super('El postulante ya tiene una postulación activa')
    this.name = 'DoublePostulationError'
  }
}

export function generarFolio(): string {
  const year = new Date().getFullYear()
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  let suffix = ''
  for (let i = 0; i < 6; i++) suffix += chars[Math.floor(Math.random() * chars.length)]
  return `CAJB-${year}-${suffix}`
}

type CrearPostulacionInput = {
  postulanteId: string
  cupoId: string
  documentos: Array<{ tipo: string; urlArchivo: string; verificado: boolean; mensaje: string }>
}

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

      let folio = generarFolio()
      // Extremely unlikely collision guard: regenerate once if a folio already exists.
      const existing = await tx.postulacion.findUnique({ where: { folio } })
      if (existing) folio = generarFolio()

      return tx.postulacion.create({
        data: {
          folio,
          postulanteId: input.postulanteId,
          cupoId: input.cupoId,
          documentos: { create: input.documentos },
        },
      })
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
  )
}

export async function obtenerPorFolio(folio: string): Promise<
  | (Postulacion & {
      documentos: { tipo: string; verificado: boolean; mensaje: string }[]
      cupo: { fecha: Date; consultorio: { nombre: string; region: string; direccion: string } }
    })
  | null
> {
  return prisma.postulacion.findUnique({
    where: { folio },
    include: {
      documentos: true,
      cupo: { include: { consultorio: true } },
    },
  })
}
