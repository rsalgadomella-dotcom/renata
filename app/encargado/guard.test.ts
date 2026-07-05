import { describe, it, expect } from 'vitest'
import { createSessionToken } from '@/lib/session'
import { resolveEncargadoAccess } from './guard'

describe('resolveEncargadoAccess', () => {
  it('redirects to /login when there is no session cookie', async () => {
    expect(await resolveEncargadoAccess(undefined)).toEqual({ ok: false, redirectTo: '/login' })
  })

  it('redirects to /login when the token is invalid', async () => {
    expect(await resolveEncargadoAccess('garbage')).toEqual({ ok: false, redirectTo: '/login' })
  })

  it('redirects to /login for a valid POSTULANTE token (wrong role)', async () => {
    const token = createSessionToken({ usuarioId: 'u1', rol: 'POSTULANTE' })
    expect(await resolveEncargadoAccess(token)).toEqual({ ok: false, redirectTo: '/login' })
  })

  it('allows access for a valid ENCARGADO token', async () => {
    const token = createSessionToken({ usuarioId: 'u2', rol: 'ENCARGADO' })
    expect(await resolveEncargadoAccess(token)).toEqual({ ok: true })
  })
})
