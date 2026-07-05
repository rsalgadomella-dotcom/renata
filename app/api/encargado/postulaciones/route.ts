import { NextRequest, NextResponse } from 'next/server'
import { readSessionToken } from '@/lib/session'
import { listarPostulaciones } from '@/lib/services/encargadoService'
import type { EstadoPostulacion } from '@prisma/client'

export async function GET(req: NextRequest) {
  const token = req.cookies.get('caj_session')?.value
  const session = token ? readSessionToken(token) : null
  if (!session || session.rol !== 'ENCARGADO') {
    return NextResponse.json({ error: 'no autorizado' }, { status: 401 })
  }

  const { searchParams } = req.nextUrl
  const postulaciones = await listarPostulaciones({
    region: searchParams.get('region') ?? undefined,
    consultorioId: searchParams.get('consultorioId') ?? undefined,
    estado: (searchParams.get('estado') || undefined) as EstadoPostulacion | undefined,
    q: searchParams.get('q') ?? undefined,
  })
  return NextResponse.json({ postulaciones })
}
