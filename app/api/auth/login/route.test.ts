import { describe, it, expect, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { prisma } from '@/lib/db/prisma'
import { readSessionToken } from '@/lib/session'
import { POST } from './route'

function buildRequest(body: unknown) {
  return new NextRequest('http://localhost/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('POST /api/auth/login', () => {
  beforeEach(async () => {
    // Orden FK-seguro: limpiar dependientes antes de Usuario para no violar
    // la llave foránea si otro archivo de test dejó postulantes. Nunca borra Consultorio.
    await prisma.documento.deleteMany()
    await prisma.postulacion.deleteMany()
    await prisma.cupoConsultorio.deleteMany()
    await prisma.postulante.deleteMany()
    await prisma.usuario.deleteMany()
  })

  it('responde 400 con un RUT inválido', async () => {
    const res = await POST(buildRequest({ rut: '10.000.000-1', nombre: 'Ana' }))
    expect(res.status).toBe(400)
  })

  it('responde 400 si faltan datos', async () => {
    const res = await POST(buildRequest({ rut: '12.345.678-5' }))
    expect(res.status).toBe(400)
  })

  it('ignora el rol enviado por el cliente y crea al RUT nuevo como POSTULANTE', async () => {
    const res = await POST(buildRequest({ rut: '12.345.678-5', nombre: 'Ana', rol: 'ENCARGADO' }))
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.usuario.rol).toBe('POSTULANTE')

    const cookie = res.cookies.get('caj_session')?.value as string
    expect(readSessionToken(cookie)?.rol).toBe('POSTULANTE')
  })

  it('inicia sesión de un ENCARGADO pre-registrado con rol ENCARGADO', async () => {
    await prisma.usuario.create({
      data: { rut: '22222222-2', nombre: 'Encargado Real', rol: 'ENCARGADO' },
    })
    const res = await POST(buildRequest({ rut: '22.222.222-2', nombre: 'x' }))
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.usuario.rol).toBe('ENCARGADO')
  })
})
