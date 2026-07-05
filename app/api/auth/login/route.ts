import { NextRequest, NextResponse } from 'next/server'
import { loginSimulado } from '@/lib/services/authService'
import { createSessionToken } from '@/lib/session'

export async function POST(req: NextRequest) {
  const body = await req.json()
  const { rut, nombre, rol } = body as { rut?: string; nombre?: string; rol?: string }

  if (!rut || !nombre || (rol !== 'POSTULANTE' && rol !== 'ENCARGADO')) {
    return NextResponse.json({ error: 'rut, nombre y rol son requeridos' }, { status: 400 })
  }

  const usuario = await loginSimulado({ rut, nombre, rol })
  const token = createSessionToken({ usuarioId: usuario.id, rol: usuario.rol })

  const res = NextResponse.json({ usuario })
  res.cookies.set('caj_session', token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 8,
  })
  return res
}
