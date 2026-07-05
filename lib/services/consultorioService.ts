import { prisma } from '@/lib/db/prisma'
import { Prisma } from '@prisma/client'
import { generarFolio, DoublePostulationError, type DocumentoInput } from './applicationService'
import type { Consultorio, CupoConsultorio } from '@prisma/client'

export async function listarPorRegion(region: string): Promise<Consultorio[]> {
  return prisma.consultorio.findMany({ where: { region }, orderBy: { nombre: 'asc' } })
}

// NOTE (Fase 1 → Fase 2 handoff): `cuposTotales` here is placeholder/simulated capacity data,
// per the Fase 1 design spec — CupoConsultorio has no real capacity source yet, so whatever
// value the FIRST request for a given consultorio/date sends is what "wins" and becomes the
// row's capacity (client-controlled). Fase 2's encargado admin panel is expected to take real
// ownership of cupo capacity management instead of leaving it implicitly client-set.
export async function obtenerOCrearCupo(
  consultorioId: string,
  fecha: Date,
  cuposTotales: number
): Promise<CupoConsultorio> {
  return prisma.cupoConsultorio.upsert({
    where: { consultorioId_fecha: { consultorioId, fecha } },
    update: {},
    create: { consultorioId, fecha, cuposTotales },
  })
}

export async function verificarDisponibilidad(
  cupoId: string
): Promise<{ disponible: boolean; cuposLibres: number }> {
  const cupo = await prisma.cupoConsultorio.findUniqueOrThrow({ where: { id: cupoId } })
  const cuposLibres = cupo.cuposTotales - cupo.cuposOcupados
  return { disponible: cuposLibres > 0, cuposLibres: Math.max(cuposLibres, 0) }
}

export async function unirseAListaEspera(
  cupoId: string,
  postulanteId?: string,
  documentos?: DocumentoInput[]
): Promise<{ posicion: number }> {
  return prisma.$transaction(
    async (tx) => {
      if (postulanteId) {
        const activa = await tx.postulacion.findFirst({
          where: {
            postulanteId,
            estado: { in: ['PENDIENTE', 'ACEPTADO'] },
          },
        })
        if (activa) throw new DoublePostulationError()
      }

      const enEspera = await tx.postulacion.count({
        where: { cupoId, enListaEspera: true },
      })
      const posicion = enEspera + 1

      if (postulanteId) {
        await tx.postulacion.create({
          data: {
            folio: generarFolio(),
            postulanteId,
            cupoId,
            enListaEspera: true,
            posicionEspera: posicion,
            ...(documentos ? { documentos: { create: documentos } } : {}),
          },
        })
      }

      return { posicion }
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
  )
}
