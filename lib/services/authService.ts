import { prisma } from '@/lib/db/prisma'
import type { Usuario } from '@prisma/client'
import { normalizarRut } from '@/lib/rut'

export async function loginSimulado(input: {
  rut: string
  nombre: string
}): Promise<Usuario> {
  const rut = normalizarRut(input.rut)
  const existente = await prisma.usuario.findUnique({ where: { rut } })
  if (existente) return existente
  return prisma.usuario.create({
    data: { rut, nombre: input.nombre, rol: 'POSTULANTE' },
  })
}

export async function obtenerUsuario(usuarioId: string): Promise<Usuario | null> {
  return prisma.usuario.findUnique({ where: { id: usuarioId } })
}
