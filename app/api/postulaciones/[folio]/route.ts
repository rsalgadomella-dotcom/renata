import { NextRequest, NextResponse } from 'next/server'
import { obtenerPorFolio } from '@/lib/services/applicationService'

export async function GET(_req: NextRequest, { params }: { params: { folio: string } }) {
  const postulacion = await obtenerPorFolio(params.folio)
  if (!postulacion) {
    return NextResponse.json({ error: 'folio no encontrado' }, { status: 404 })
  }
  return NextResponse.json({ postulacion })
}
