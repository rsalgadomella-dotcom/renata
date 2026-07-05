import { NextRequest, NextResponse } from 'next/server'
import { readSessionToken } from '@/lib/session'
import { prisma } from '@/lib/db/prisma'
import { obtenerOCrearCupo, verificarDisponibilidad, unirseAListaEspera } from '@/lib/services/consultorioService'
import { crearPostulacion, DoublePostulationError, CupoAgotadoError } from '@/lib/services/applicationService'

export async function POST(req: NextRequest) {
  const token = req.cookies.get('caj_session')?.value
  const session = token ? readSessionToken(token) : null
  if (!session || session.rol !== 'POSTULANTE') {
    return NextResponse.json({ error: 'no autenticado' }, { status: 401 })
  }

  const body = await req.json()
  const { consultorioId, fecha, cuposTotales, documentos, personales, academicos } = body as {
    consultorioId: string
    fecha: string
    cuposTotales: number
    documentos: Array<{ tipo: string; urlArchivo: string; verificado: boolean; mensaje: string }>
    personales: {
      apellido: string
      fechaNacimiento: string
      domicilio: string
      comuna: string
      telefono: string
      email: string
    }
    academicos: {
      universidad: string
      sede: string
      situacionAcademica: string
      anioEgreso: string
    }
  }

  const postulanteData = {
    apellido: personales.apellido,
    fechaNacimiento: new Date(personales.fechaNacimiento),
    domicilio: personales.domicilio,
    comuna: personales.comuna,
    telefono: personales.telefono,
    email: personales.email,
    universidad: academicos.universidad,
    sede: academicos.sede,
    situacionAcademica: academicos.situacionAcademica,
    anioEgreso: academicos.anioEgreso ? parseInt(academicos.anioEgreso, 10) : null,
  }

  const postulante = await prisma.postulante.upsert({
    where: { usuarioId: session.usuarioId },
    update: postulanteData,
    create: { usuarioId: session.usuarioId, ...postulanteData },
  })

  const cupo = await obtenerOCrearCupo(consultorioId, new Date(fecha), cuposTotales)
  const disponibilidad = await verificarDisponibilidad(cupo.id)

  // unirseAListaEspera(cupoId, postulanteId) atomically computes the waitlist position and
  // creates the Postulacion record (with enListaEspera/posicionEspera already set) inside a
  // single Serializable transaction — calling crearPostulacion separately and patching
  // enListaEspera afterward, as in the original brief, would reintroduce the race the
  // transaction is meant to prevent, since the two writes would happen outside a shared
  // transaction.
  async function unirseAListaEsperaYResponder() {
    const { posicion } = await unirseAListaEspera(cupo.id, postulante.id)
    const postulacion = await prisma.postulacion.findFirstOrThrow({
      where: { cupoId: cupo.id, postulanteId: postulante.id, posicionEspera: posicion },
      orderBy: { createdAt: 'desc' },
    })
    return NextResponse.json({ postulacion, enListaEspera: true, posicion })
  }

  try {
    if (disponibilidad.disponible) {
      try {
        const postulacion = await crearPostulacion({
          postulanteId: postulante.id,
          cupoId: cupo.id,
          documentos,
        })
        return NextResponse.json({ postulacion, enListaEspera: false })
      } catch (err) {
        if (err instanceof CupoAgotadoError) {
          // The cupo filled up between our initial verificarDisponibilidad check and the
          // transactional re-check inside crearPostulacion (TOCTOU race with a concurrent
          // request). Fall back to the same waitlist path used when disponibilidad was
          // already false.
          return await unirseAListaEsperaYResponder()
        }
        throw err
      }
    }

    return await unirseAListaEsperaYResponder()
  } catch (err) {
    if (err instanceof DoublePostulationError) {
      return NextResponse.json({ error: err.message }, { status: 409 })
    }
    throw err
  }
}
