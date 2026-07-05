import { prisma } from '@/lib/db/prisma'
import { readSessionToken } from '@/lib/session'

export async function resolvePostulacionAccess(
  cookieValue: string | undefined
): Promise<{ ok: true } | { ok: false; redirectTo: string }> {
  if (!cookieValue) return { ok: false, redirectTo: '/login' }

  const session = readSessionToken(cookieValue)
  if (!session || session.rol !== 'POSTULANTE') return { ok: false, redirectTo: '/login' }

  const postulante = await prisma.postulante.findUnique({ where: { usuarioId: session.usuarioId } })
  if (!postulante) return { ok: true }

  const activa = await prisma.postulacion.findFirst({
    where: { postulanteId: postulante.id, estado: { in: ['PENDIENTE', 'ACEPTADO'] } },
  })
  if (activa) return { ok: false, redirectTo: `/seguimiento/${activa.folio}` }

  return { ok: true }
}
