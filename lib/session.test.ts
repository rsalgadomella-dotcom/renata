import { describe, it, expect } from 'vitest'
import { createHmac } from 'crypto'
import { createSessionToken, readSessionToken } from './session'

const OCHO_HORAS = 1000 * 60 * 60 * 8

describe('session token', () => {
  it('round-trips a valid payload and includes an expiry', () => {
    const token = createSessionToken({ usuarioId: 'abc123', rol: 'POSTULANTE' })
    const payload = readSessionToken(token)
    expect(payload?.usuarioId).toBe('abc123')
    expect(payload?.rol).toBe('POSTULANTE')
    expect(typeof payload?.exp).toBe('number')
  })

  it('rejects a tampered token', () => {
    const token = createSessionToken({ usuarioId: 'abc123', rol: 'POSTULANTE' })
    const tampered = token.slice(0, -2) + 'xx'
    expect(readSessionToken(tampered)).toBeNull()
  })

  it('rejects garbage input', () => {
    expect(readSessionToken('not-a-real-token')).toBeNull()
  })

  it('rejects an expired token', () => {
    // Emitido en t=0 (exp = 8h); leído justo después de que venció.
    const token = createSessionToken({ usuarioId: 'abc123', rol: 'POSTULANTE' }, 0)
    expect(readSessionToken(token, OCHO_HORAS + 1)).toBeNull()
  })

  it('rejects a legacy token that has no exp field', () => {
    // Re-firma la misma estructura de producción pero sobre un payload SIN exp.
    const data = Buffer.from(
      JSON.stringify({ usuarioId: 'abc123', rol: 'POSTULANTE' }),
    ).toString('base64url')
    const signature = createHmac('sha256', process.env.SESSION_SECRET as string)
      .update(data)
      .digest('base64url')
    expect(readSessionToken(`${data}.${signature}`)).toBeNull()
  })
})
