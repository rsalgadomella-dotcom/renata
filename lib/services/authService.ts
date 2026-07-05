import { prisma } from '@/lib/db/prisma'
import type { Rol, Usuario } from '@prisma/client'

export async function loginSimulado(input: {
  rut: string
  nombre: string
  rol: Rol
}): Promise<Usuario> {
  return prisma.usuario.upsert({
    where: { rut: input.rut },
    update: {},
    create: { rut: input.rut, nombre: input.nombre, rol: input.rol },
  })
}

export async function obtenerUsuario(usuarioId: string): Promise<Usuario | null> {
  return prisma.usuario.findUnique({ where: { id: usuarioId } })
}
