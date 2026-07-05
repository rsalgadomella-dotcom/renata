import { prisma } from '@/lib/db/prisma'
import type { SessionPayload } from '@/lib/session'

export type ResultadoDescarga =
  | { ok: true; documento: { contenido: Uint8Array<ArrayBuffer>; tipoMime: string; nombreArchivo: string } }
  | { ok: false; status: 403 | 404 }

export async function obtenerDocumentoAutorizado(
  id: string,
  session: SessionPayload
): Promise<ResultadoDescarga> {
  const doc = await prisma.documento.findUnique({
    where: { id },
    select: {
      contenido: true,
      tipoMime: true,
      nombreArchivo: true,
      postulacion: { select: { postulante: { select: { usuarioId: true } } } },
    },
  })
  if (!doc) return { ok: false, status: 404 }
  if (session.rol !== 'ENCARGADO' && doc.postulacion.postulante.usuarioId !== session.usuarioId) {
    return { ok: false, status: 403 }
  }
  return {
    ok: true,
    documento: { contenido: doc.contenido, tipoMime: doc.tipoMime, nombreArchivo: doc.nombreArchivo },
  }
}
