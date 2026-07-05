import { readSessionToken } from '@/lib/session'

export async function resolveEncargadoAccess(
  cookieValue: string | undefined
): Promise<{ ok: true } | { ok: false; redirectTo: string }> {
  if (!cookieValue) return { ok: false, redirectTo: '/login' }
  const session = readSessionToken(cookieValue)
  if (!session || session.rol !== 'ENCARGADO') return { ok: false, redirectTo: '/login' }
  return { ok: true }
}
