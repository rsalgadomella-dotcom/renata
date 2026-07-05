import { NextRequest, NextResponse } from 'next/server'
import { readSessionToken } from '@/lib/session'
import { parseFechaSolo } from '@/lib/fecha'
import {
  actualizarPostulacion,
  ValidacionEncargadoError,
  PostulacionNoEncontradaError,
} from '@/lib/services/encargadoService'

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const token = req.cookies.get('caj_session')?.value
  const session = token ? readSessionToken(token) : null
  if (!session || session.rol !== 'ENCARGADO') {
    return NextResponse.json({ error: 'no autorizado' }, { status: 401 })
  }

  const body = await req.json()

  try {
    const postulacion = await actualizarPostulacion(params.id, {
      estado: body.estado,
      motivoRechazo: body.motivoRechazo,
      inicioFecha: body.inicioFecha ? parseFechaSolo(body.inicioFecha) : undefined,
      inicioHora: body.inicioHora,
      inicioLugar: body.inicioLugar,
      observaciones: body.observaciones,
    })
    return NextResponse.json({ postulacion })
  } catch (err) {
    if (err instanceof PostulacionNoEncontradaError) {
      return NextResponse.json({ error: 'postulación no encontrada' }, { status: 404 })
    }
    if (err instanceof ValidacionEncargadoError) {
      return NextResponse.json({ error: err.message }, { status: 400 })
    }
    throw err
  }
}
