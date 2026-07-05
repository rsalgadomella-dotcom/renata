import { NextRequest, NextResponse } from 'next/server'
import { loginSimulado } from '@/lib/services/authService'
import { createSessionToken } from '@/lib/session'
import { rutEsValido } from '@/lib/rut'

export async function POST(req: NextRequest) {
  const body = await req.json()
  const { rut, nombre } = body as { rut?: string; nombre?: string }

  if (!rut || !nombre) {
    return NextResponse.json({ error: 'rut y nombre son requeridos' }, { status: 400 })
  }
  if (!rutEsValido(rut)) {
    return NextResponse.json({ error: 'RUT inválido' }, { status: 400 })
  }

  const usuario = await loginSimulado({ rut, nombre })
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
