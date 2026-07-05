import { NextRequest, NextResponse } from 'next/server'
import { readSessionToken } from '@/lib/session'
import { prisma } from '@/lib/db/prisma'
import { obtenerOCrearCupo, verificarDisponibilidad, unirseAListaEspera } from '@/lib/services/consultorioService'
import { crearPostulacion, DoublePostulationError, CupoAgotadoError, type DocumentoInput } from '@/lib/services/applicationService'
import { verificarFormato } from '@/lib/verificacionDocumento'

export async function POST(req: NextRequest) {
  const token = req.cookies.get('caj_session')?.value
  const session = token ? readSessionToken(token) : null
  if (!session || session.rol !== 'POSTULANTE') {
    return NextResponse.json({ error: 'no autenticado' }, { status: 401 })
  }

  const form = await req.formData()
  const payloadRaw = form.get('payload')
  if (typeof payloadRaw !== 'string') {
    return NextResponse.json({ error: 'payload requerido' }, { status: 400 })
  }
  const { consultorioId, fecha, cuposTotales, personales, academicos, documentos: documentosMeta } = JSON.parse(payloadRaw) as {
    consultorioId: string
    fecha: string
    cuposTotales: number
    personales: { apellido: string; fechaNacimiento: string; domicilio: string; comuna: string; telefono: string; email: string }
    academicos: { universidad: string; sede: string; situacionAcademica: string; anioEgreso: string }
    documentos: { tipo: string }[]
  }

  const documentos: DocumentoInput[] = []
  for (const meta of documentosMeta) {
    // No usar `instanceof File`: en jsdom (tests) el File global difiere del File que
    // devuelve req.formData() (undici), y el instanceof falla entre realms. Un valor de
    // FormData es string o file-like; descartamos string/null y tratamos el resto como archivo.
    const archivo = form.get(`archivo:${meta.tipo}`)
    if (!archivo || typeof archivo === 'string') {
      return NextResponse.json({ error: `Falta el archivo para ${meta.tipo}` }, { status: 400 })
    }
    const verif = verificarFormato({ nombreArchivo: archivo.name, tamanioBytes: archivo.size, tipoMime: archivo.type })
    if (!verif.verificado) {
      return NextResponse.json({ error: `${meta.tipo}: ${verif.mensaje}` }, { status: 400 })
    }
    documentos.push({
      tipo: meta.tipo,
      nombreArchivo: archivo.name,
      tipoMime: archivo.type,
      tamanioBytes: archivo.size,
      contenido: new Uint8Array(await archivo.arrayBuffer()),
      verificado: true,
      mensaje: verif.mensaje,
    })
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

  async function unirseAListaEsperaYResponder() {
    const { posicion } = await unirseAListaEspera(cupo.id, postulante.id, documentos)
    const postulacion = await prisma.postulacion.findFirstOrThrow({
      where: { cupoId: cupo.id, postulanteId: postulante.id, posicionEspera: posicion },
      orderBy: { createdAt: 'desc' },
    })
    return NextResponse.json({ postulacion, enListaEspera: true, posicion })
  }

  try {
    if (disponibilidad.disponible) {
      try {
        const postulacion = await crearPostulacion({ postulanteId: postulante.id, cupoId: cupo.id, documentos })
        return NextResponse.json({ postulacion, enListaEspera: false })
      } catch (err) {
        if (err instanceof CupoAgotadoError) {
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
