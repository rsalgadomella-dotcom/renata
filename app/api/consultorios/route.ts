import { NextRequest, NextResponse } from 'next/server'
import { listarPorRegion } from '@/lib/services/consultorioService'
import { REGIONES } from '@/lib/regions'

export async function GET(req: NextRequest) {
  const region = req.nextUrl.searchParams.get('region')
  if (!region || !(REGIONES as readonly string[]).includes(region)) {
    return NextResponse.json({ error: 'region inválida' }, { status: 400 })
  }
  const consultorios = await listarPorRegion(region)
  return NextResponse.json({ consultorios })
}
