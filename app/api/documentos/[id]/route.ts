import { NextRequest, NextResponse } from 'next/server'
import { readSessionToken } from '@/lib/session'
import { obtenerDocumentoAutorizado } from '@/lib/services/documentoService'

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const token = req.cookies.get('caj_session')?.value
  const session = token ? readSessionToken(token) : null
  if (!session) return NextResponse.json({ error: 'no autenticado' }, { status: 401 })

  const resultado = await obtenerDocumentoAutorizado(params.id, session)
  if (!resultado.ok) {
    const error = resultado.status === 404 ? 'documento no encontrado' : 'no autorizado'
    return NextResponse.json({ error }, { status: resultado.status })
  }

  const { contenido, tipoMime, nombreArchivo } = resultado.documento
  return new NextResponse(contenido, {
    headers: {
      'Content-Type': tipoMime,
      'Content-Disposition': `inline; filename="${nombreArchivo}"`,
    },
  })
}
