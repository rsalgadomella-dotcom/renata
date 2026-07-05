import { createHmac, timingSafeEqual } from 'crypto'

export type Rol = 'POSTULANTE' | 'ENCARGADO'

export type SessionPayload = {
  usuarioId: string
  rol: Rol
  exp: number
}

const TTL_MS = 1000 * 60 * 60 * 8 // 8 horas

function secret(): string {
  const s = process.env.SESSION_SECRET
  if (!s) throw new Error('SESSION_SECRET no está configurado')
  return s
}

function sign(data: string): string {
  return createHmac('sha256', secret()).update(data).digest('base64url')
}

export function createSessionToken(
  payload: { usuarioId: string; rol: Rol },
  nowMs: number = Date.now(),
): string {
  const full: SessionPayload = { ...payload, exp: nowMs + TTL_MS }
  const data = Buffer.from(JSON.stringify(full)).toString('base64url')
  const signature = sign(data)
  return `${data}.${signature}`
}

export function readSessionToken(
  token: string,
  nowMs: number = Date.now(),
): SessionPayload | null {
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [data, signature] = parts
  const expected = sign(data)
  const a = Buffer.from(signature)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  try {
    const payload = JSON.parse(
      Buffer.from(data, 'base64url').toString('utf8'),
    ) as SessionPayload
    if (typeof payload.exp !== 'number' || payload.exp < nowMs) return null
    return payload
  } catch {
    return null
  }
}
