import { NextRequest, NextResponse } from 'next/server'
import { readSessionToken } from '@/lib/session'
import { obtenerUsuario } from '@/lib/services/authService'

export async function GET(req: NextRequest) {
  const token = req.cookies.get('caj_session')?.value
  if (!token) return NextResponse.json({ usuario: null }, { status: 401 })

  const payload = readSessionToken(token)
  if (!payload) return NextResponse.json({ usuario: null }, { status: 401 })

  const usuario = await obtenerUsuario(payload.usuarioId)
  if (!usuario) return NextResponse.json({ usuario: null }, { status: 401 })

  return NextResponse.json({ usuario })
}
