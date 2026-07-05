import { NextRequest, NextResponse } from 'next/server'
import { readSessionToken } from '@/lib/session'
import { obtenerKPIs, obtenerVolumenPorRegion, obtenerVolumenPorMes } from '@/lib/services/reportesService'

export async function GET(req: NextRequest) {
  const token = req.cookies.get('caj_session')?.value
  const session = token ? readSessionToken(token) : null
  if (!session || session.rol !== 'ENCARGADO') {
    return NextResponse.json({ error: 'no autorizado' }, { status: 401 })
  }

  const [kpis, volumenPorRegion, volumenPorMes] = await Promise.all([
    obtenerKPIs(),
    obtenerVolumenPorRegion(),
    obtenerVolumenPorMes(),
  ])
  return NextResponse.json({ kpis, volumenPorRegion, volumenPorMes })
}
