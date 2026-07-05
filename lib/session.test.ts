import { describe, it, expect } from 'vitest'
import { createSessionToken, readSessionToken } from './session'

describe('session token', () => {
  it('round-trips a valid payload', () => {
    const token = createSessionToken({ usuarioId: 'abc123', rol: 'POSTULANTE' })
    const payload = readSessionToken(token)
    expect(payload).toEqual({ usuarioId: 'abc123', rol: 'POSTULANTE' })
  })

  it('rejects a tampered token', () => {
    const token = createSessionToken({ usuarioId: 'abc123', rol: 'POSTULANTE' })
    const tampered = token.slice(0, -2) + 'xx'
    expect(readSessionToken(tampered)).toBeNull()
  })

  it('rejects garbage input', () => {
    expect(readSessionToken('not-a-real-token')).toBeNull()
  })
})
