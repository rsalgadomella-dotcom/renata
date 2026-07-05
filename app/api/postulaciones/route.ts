import { NextRequest, NextResponse } from 'next/server'
import { readSessionToken } from '@/lib/session'
import { prisma } from '@/lib/db/prisma'
import { obtenerOCrearCupo, verificarDisponibilidad, unirseAListaEspera } from '@/lib/services/consultorioService'
import { crearPostulacion, DoublePostulationError } from '@/lib/services/applicationService'

export async function POST(req: NextRequest) {
  const token = req.cookies.get('caj_session')?.value
  const session = token ? readSessionToken(token) : null
  if (!session || session.rol !== 'POSTULANTE') {
    return NextResponse.json({ error: 'no autenticado' }, { status: 401 })
  }

  const postulante = await prisma.postulante.findUnique({ where: { usuarioId: session.usuarioId } })
  if (!postulante) {
    return NextResponse.json({ error: 'faltan antecedentes de postulante' }, { status: 400 })
  }

  const body = await req.json()
  const { consultorioId, fecha, cuposTotales, documentos } = body as {
    consultorioId: string
    fecha: string
    cuposTotales: number
    documentos: Array<{ tipo: string; urlArchivo: string; verificado: boolean; mensaje: string }>
  }

  const cupo = await obtenerOCrearCupo(consultorioId, new Date(fecha), cuposTotales)
  const disponibilidad = await verificarDisponibilidad(cupo.id)

  try {
    if (disponibilidad.disponible) {
      const postulacion = await crearPostulacion({
        postulanteId: postulante.id,
        cupoId: cupo.id,
        documentos,
      })
      await prisma.cupoConsultorio.update({
        where: { id: cupo.id },
        data: { cuposOcupados: { increment: 1 } },
      })
      return NextResponse.json({ postulacion, enListaEspera: false })
    }

    // unirseAListaEspera does not check for an existing active postulación itself
    // (that guard lives in crearPostulacion), so it is replicated here to keep the
    // double-postulación rule in effect on the waitlist path too.
    const activa = await prisma.postulacion.findFirst({
      where: { postulanteId: postulante.id, estado: { in: ['PENDIENTE', 'ACEPTADO'] } },
    })
    if (activa) throw new DoublePostulationError()

    // unirseAListaEspera(cupoId, postulanteId) atomically computes the waitlist
    // position and creates the Postulacion record (with enListaEspera/posicionEspera
    // already set) inside a single Serializable transaction — calling crearPostulacion
    // separately and patching enListaEspera afterward, as in the original brief, would
    // reintroduce the race the transaction is meant to prevent, since the two writes
    // would happen outside a shared transaction.
    const { posicion } = await unirseAListaEspera(cupo.id, postulante.id)
    const postulacion = await prisma.postulacion.findFirstOrThrow({
      where: { cupoId: cupo.id, postulanteId: postulante.id, posicionEspera: posicion },
      orderBy: { createdAt: 'desc' },
    })
    return NextResponse.json({ postulacion, enListaEspera: true, posicion })
  } catch (err) {
    if (err instanceof DoublePostulationError) {
      return NextResponse.json({ error: err.message }, { status: 409 })
    }
    throw err
  }
}
