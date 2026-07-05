# Login endurecido (ClaveÚnica simulada robusta) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cerrar los tres huecos del login simulado de CAJ Biobío — el cliente elige su rol, no se valida el RUT, y la sesión no expira del lado del servidor — sin cambiar el esquema de datos.

**Architecture:** Mismo patrón Next.js App Router + Prisma/Postgres + capa de servicios de las Fases 1-2. El rol de la sesión se deriva de la fila `Usuario` en la base de datos (no del cliente); los encargados vienen pre-registrados en el seed; se agrega validación de RUT chileno y expiración firmada dentro del token de sesión.

**Tech Stack:** Next.js 14 (App Router), TypeScript (strict), Prisma, PostgreSQL, Vitest + @testing-library/react. Sin dependencias nuevas.

## Global Constraints

- TypeScript strict mode.
- Formato canónico de RUT en toda la app: sin puntos, con guión, dígito verificador `K` en mayúscula (ej. `11111111-1`). Es el formato en el que el seed ya guarda los RUTs.
- Ningún componente de UI importa `@prisma/client` directamente; solo `lib/services/*` y `lib/db/*` lo hacen.
- Nunca borrar los 128 registros reales de `Consultorio` en `beforeEach`/`afterEach` de ningún test.
- Se conservan las propiedades ya presentes de la cookie: `httpOnly`, `sameSite=lax`, firma HMAC-SHA256.
- Paleta (sin cambios de UI de fondo): navy `#0B2545`, azul `#1E5C97`, dorado `#C9A227`, blanco. Clases `caj-navy` / `caj-blue` / `caj-gold` ya existentes.

---

## File Structure

```
lib/rut.ts                          → NUEVO: normalizarRut(), rutEsValido()
lib/rut.test.ts                     → NUEVO
lib/session.ts                      → MODIFICAR: agregar `exp` al payload firmado
lib/session.test.ts                 → MODIFICAR: exp presente, token vencido, token sin exp
lib/services/authService.ts         → MODIFICAR: loginSimulado ya no recibe `rol`; deriva de la BD
lib/services/authService.test.ts    → MODIFICAR: nuevos casos de rol derivado + RUT normalizado
app/api/auth/login/route.ts         → MODIFICAR: valida RUT (400), ignora `rol` del cliente
app/api/auth/login/route.test.ts    → NUEVO
app/login/page.tsx                  → MODIFICAR: un solo botón "Ingresar", redirige según rol real
app/login/page.test.tsx             → MODIFICAR: un solo botón
prisma/seed.ts                      → MODIFICAR: dejar explícita la lista de encargados (whitelist)
README.md                           → MODIFICAR: documentar RUTs de demo
docs/superpowers/plans/2026-07-05-login-endurecido-verification.md → NUEVO (Task 6)
```

---

## Task 0: `lib/rut.ts` — normalización y validación de RUT

**Files:**
- Create: `lib/rut.ts`
- Test: `lib/rut.test.ts`

**Interfaces:**
- Consumes: nada.
- Produces:
  - `normalizarRut(rut: string): string` — devuelve el RUT en formato canónico (sin puntos, con guión, K mayúscula).
  - `rutEsValido(rut: string): boolean` — valida el dígito verificador (módulo 11). Usado por `authService` (Task 2) y la ruta de login (Task 3).

- [ ] **Step 1: Escribir el test que falla**

Create `lib/rut.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { normalizarRut, rutEsValido } from './rut'

describe('normalizarRut', () => {
  it('quita puntos y deja guión + DV en mayúscula', () => {
    expect(normalizarRut('22.222.222-2')).toBe('22222222-2')
    expect(normalizarRut('11.111.111-1')).toBe('11111111-1')
    expect(normalizarRut('12345678-5')).toBe('12345678-5')
    expect(normalizarRut('6000000-k')).toBe('6000000-K')
  })
})

describe('rutEsValido', () => {
  it('acepta RUTs con dígito verificador correcto', () => {
    expect(rutEsValido('11.111.111-1')).toBe(true)
    expect(rutEsValido('22222222-2')).toBe(true)
    expect(rutEsValido('12.345.678-5')).toBe(true)
    expect(rutEsValido('6.000.000-K')).toBe(true)
  })

  it('rechaza RUTs con dígito verificador incorrecto o mal formados', () => {
    expect(rutEsValido('10.000.000-1')).toBe(false)
    expect(rutEsValido('11111111-2')).toBe(false)
    expect(rutEsValido('abc')).toBe(false)
    expect(rutEsValido('123')).toBe(false)
  })
})
```

- [ ] **Step 2: Correr el test para ver que falla**

Run: `npm test -- rut`
Expected: FAIL — `Cannot find module './rut'`.

- [ ] **Step 3: Implementar `lib/rut.ts`**

```ts
export function normalizarRut(rut: string): string {
  const limpio = rut.replace(/[.\-\s]/g, '').toUpperCase()
  if (limpio.length < 2) return limpio
  const cuerpo = limpio.slice(0, -1)
  const dv = limpio.slice(-1)
  return `${cuerpo}-${dv}`
}

export function rutEsValido(rut: string): boolean {
  const limpio = rut.replace(/[.\-\s]/g, '').toUpperCase()
  if (!/^\d{7,8}[0-9K]$/.test(limpio)) return false
  const cuerpo = limpio.slice(0, -1)
  const dv = limpio.slice(-1)
  let suma = 0
  let factor = 2
  for (let i = cuerpo.length - 1; i >= 0; i--) {
    suma += parseInt(cuerpo[i], 10) * factor
    factor = factor === 7 ? 2 : factor + 1
  }
  const resto = 11 - (suma % 11)
  const dvEsperado = resto === 11 ? '0' : resto === 10 ? 'K' : String(resto)
  return dv === dvEsperado
}
```

- [ ] **Step 4: Correr el test para ver que pasa**

Run: `npm test -- rut`
Expected: PASS (2 describe / todas las aserciones).

- [ ] **Step 5: Commit**

```bash
git add lib/rut.ts lib/rut.test.ts
git commit -m "feat: add lib/rut with RUT normalization and mod-11 validation"
```

---

## Task 1: `lib/session.ts` — expiración del lado del servidor

**Files:**
- Modify: `lib/session.ts`
- Test: `lib/session.test.ts`

**Interfaces:**
- Consumes: `crypto` (Node) y `SESSION_SECRET`.
- Produces:
  - `createSessionToken(payload: { usuarioId: string; rol: Rol }, nowMs?: number): string` — firma un token que incluye `exp = nowMs + 8h`.
  - `readSessionToken(token: string, nowMs?: number): SessionPayload | null` — devuelve `null` si la firma es inválida, si falta `exp`, o si `exp < nowMs`.
  - `SessionPayload = { usuarioId: string; rol: Rol; exp: number }`.
  - Los callers existentes (`app/encargado/guard.ts`, `app/postulacion/guard.ts`, `app/api/**`) siguen usando `createSessionToken({ usuarioId, rol })` sin cambios — la firma acepta ese mismo primer argumento.

- [ ] **Step 1: Actualizar el test (nuevos casos de expiración)**

Replace the contents of `lib/session.test.ts` with:

```ts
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
```

- [ ] **Step 2: Correr el test para ver que falla**

Run: `npm test -- session`
Expected: FAIL — el caso "expired" y/o "legacy" fallan porque `readSessionToken` aún no valida `exp` (los nuevos tests no compilan/no pasan contra la versión actual).

- [ ] **Step 3: Modificar `lib/session.ts`**

Replace the entire file with:

```ts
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
```

- [ ] **Step 4: Correr el test para ver que pasa**

Run: `npm test -- session`
Expected: PASS (5 casos).

- [ ] **Step 5: Correr los tests que dependen de la sesión (sin regresiones)**

Run: `npm test -- guard route`
Expected: PASS — los guards y las rutas siguen leyendo tokens válidos (ahora con `exp` a +8h).

- [ ] **Step 6: Commit**

```bash
git add lib/session.ts lib/session.test.ts
git commit -m "feat: add server-side expiry to session tokens"
```

---

## Task 2: `lib/services/authService.ts` — el rol lo decide el servidor

**Files:**
- Modify: `lib/services/authService.ts`
- Test: `lib/services/authService.test.ts`

**Interfaces:**
- Consumes: `prisma` (`lib/db/prisma.ts`), `normalizarRut` (Task 0).
- Produces:
  - `loginSimulado(input: { rut: string; nombre: string }): Promise<Usuario>` — **ya no recibe `rol`**. Normaliza el RUT; si el `Usuario` existe lo devuelve tal cual (su rol de la BD manda); si no existe lo crea como `POSTULANTE`.
  - `obtenerUsuario(usuarioId: string): Promise<Usuario | null>` — sin cambios.
  - Usado por la ruta de login (Task 3).

- [ ] **Step 1: Actualizar el test**

Replace the contents of `lib/services/authService.test.ts` with:

```ts
import { describe, it, expect, beforeEach } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { loginSimulado, obtenerUsuario } from './authService'

describe('authService', () => {
  beforeEach(async () => {
    await prisma.usuario.deleteMany()
  })

  it('crea un Usuario POSTULANTE en el primer ingreso, con el RUT normalizado', async () => {
    const usuario = await loginSimulado({ rut: '12.345.678-5', nombre: 'Ana Soto' })
    expect(usuario.rut).toBe('12345678-5')
    expect(usuario.rol).toBe('POSTULANTE')
  })

  it('nunca crea un ENCARGADO vía login', async () => {
    const usuario = await loginSimulado({ rut: '12.345.678-5', nombre: 'Ana Soto' })
    expect(usuario.rol).toBe('POSTULANTE')
  })

  it('conserva el rol de un ENCARGADO pre-registrado (seed) e ignora el nombre enviado', async () => {
    await prisma.usuario.create({
      data: { rut: '22222222-2', nombre: 'Encargado Real', rol: 'ENCARGADO' },
    })
    const usuario = await loginSimulado({ rut: '22.222.222-2', nombre: 'Nombre Ignorado' })
    expect(usuario.rol).toBe('ENCARGADO')
    expect(usuario.nombre).toBe('Encargado Real')
  })

  it('reutiliza el Usuario en un segundo ingreso con el mismo RUT (normalizado)', async () => {
    const first = await loginSimulado({ rut: '12.345.678-5', nombre: 'Ana Soto' })
    const second = await loginSimulado({ rut: '12345678-5', nombre: 'Ana Soto' })
    expect(second.id).toBe(first.id)
    expect(await prisma.usuario.count()).toBe(1)
  })

  it('devuelve null para un usuarioId desconocido', async () => {
    expect(await obtenerUsuario('does-not-exist')).toBeNull()
  })
})
```

- [ ] **Step 2: Correr el test para ver que falla**

Run: `npm test -- authService`
Expected: FAIL — `loginSimulado` aún exige/usa `rol` y no normaliza; los casos nuevos fallan.

- [ ] **Step 3: Modificar `lib/services/authService.ts`**

Replace the entire file with:

```ts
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
```

- [ ] **Step 4: Correr el test para ver que pasa**

Run: `npm test -- authService`
Expected: PASS (5 casos).

- [ ] **Step 5: Commit**

```bash
git add lib/services/authService.ts lib/services/authService.test.ts
git commit -m "feat: derive login role from DB, drop client-supplied rol"
```

---

## Task 3: `app/api/auth/login/route.ts` — validar RUT e ignorar el rol del cliente

**Files:**
- Modify: `app/api/auth/login/route.ts`
- Test: `app/api/auth/login/route.test.ts` (nuevo)

**Interfaces:**
- Consumes: `loginSimulado` (Task 2), `createSessionToken` (Task 1), `rutEsValido` (Task 0), `readSessionToken` (Task 1, solo en el test).
- Produces: `POST /api/auth/login` con body `{ rut, nombre }`. `400` si faltan datos o el RUT es inválido; `200` con `{ usuario }` y cookie `caj_session` firmada con el rol **real** de la BD. Consumido por `app/login/page.tsx` (Task 4).

- [ ] **Step 1: Escribir el test que falla**

Create `app/api/auth/login/route.test.ts`:

```ts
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
```

- [ ] **Step 2: Correr el test para ver que falla**

Run: `npm test -- api/auth/login`
Expected: FAIL — la ruta actual no valida el RUT (no devuelve 400 para `10.000.000-1`) y confía en el `rol` del cliente.

- [ ] **Step 3: Modificar `app/api/auth/login/route.ts`**

Replace the entire file with:

```ts
import { NextRequest, NextResponse } from 'next/server'
import { loginSimulado } from '@/lib/services/authService'
import { createSessionToken } from '@/lib/session'
import { rutEsValido } from '@/lib/rut'

export async function POST(req: NextRequest) {
  const body = await req.json()
  const { rut, nombre } = body as { rut?: string; nombre?: string }

  if (!rut || !nombre) {
    return NextResponse.json({ error: 'rut y nombre son requeridos' }, { status: 400 })
  }
  if (!rutEsValido(rut)) {
    return NextResponse.json({ error: 'RUT inválido' }, { status: 400 })
  }

  const usuario = await loginSimulado({ rut, nombre })
  const token = createSessionToken({ usuarioId: usuario.id, rol: usuario.rol })

  const res = NextResponse.json({ usuario })
  res.cookies.set('caj_session', token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 8,
  })
  return res
}
```

- [ ] **Step 4: Correr el test para ver que pasa**

Run: `npm test -- api/auth/login`
Expected: PASS (4 casos).

- [ ] **Step 5: Commit**

```bash
git add app/api/auth/login/route.ts app/api/auth/login/route.test.ts
git commit -m "feat: validate RUT and ignore client rol in login route"
```

---

## Task 4: `app/login/page.tsx` — un solo botón "Ingresar"

**Files:**
- Modify: `app/login/page.tsx`
- Test: `app/login/page.test.tsx`

**Interfaces:**
- Consumes: `POST /api/auth/login` (Task 3), que devuelve `{ usuario }` con `usuario.rol`.
- Produces: página de login con un único botón. Redirige según el rol real: `ENCARGADO → /encargado`, en otro caso `→ /postulacion`.

- [ ] **Step 1: Actualizar el test**

Replace the contents of `app/login/page.test.tsx` with:

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import LoginPage from './page'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}))

describe('LoginPage', () => {
  it('muestra RUT, nombre y un único botón Ingresar (sin botones de rol)', () => {
    render(<LoginPage />)
    expect(screen.getByLabelText(/rut/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/nombre/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /ingresar/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /encargado/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /postulante/i })).toBeNull()
  })
})
```

- [ ] **Step 2: Correr el test para ver que falla**

Run: `npm test -- login/page`
Expected: FAIL — todavía existen los botones "Postulante" y "Encargado".

- [ ] **Step 3: Modificar `app/login/page.tsx`**

Replace the entire file with:

```tsx
'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function LoginPage() {
  const router = useRouter()
  const [rut, setRut] = useState('')
  const [nombre, setNombre] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function ingresar() {
    setError(null)
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rut, nombre }),
    })
    if (!res.ok) {
      setError('No se pudo ingresar. Verifica tu RUT y nombre.')
      return
    }
    const data = await res.json()
    router.push(data.usuario.rol === 'ENCARGADO' ? '/encargado' : '/postulacion')
  }

  return (
    <main className="min-h-screen bg-caj-navy text-white flex items-center justify-center p-6">
      <div className="bg-white text-caj-navy rounded-lg p-8 w-full max-w-md">
        <h1 className="font-serif text-2xl mb-6">Ingresar con ClaveÚnica (simulado)</h1>

        <label htmlFor="rut" className="block text-sm font-sans mb-1">RUT</label>
        <input
          id="rut"
          value={rut}
          onChange={(e) => setRut(e.target.value)}
          className="w-full border rounded px-3 py-2 mb-4"
          placeholder="11.111.111-1"
        />

        <label htmlFor="nombre" className="block text-sm font-sans mb-1">Nombre completo</label>
        <input
          id="nombre"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          className="w-full border rounded px-3 py-2 mb-2"
          placeholder="Ana Soto"
        />
        <p className="text-xs text-gray-500 mb-6">Tu nombre se usa solo si es tu primer ingreso.</p>

        {error && <p className="text-red-600 text-sm mb-4">{error}</p>}

        <button
          onClick={ingresar}
          className="w-full bg-caj-blue text-white rounded py-2 font-sans"
        >
          Ingresar
        </button>
      </div>
    </main>
  )
}
```

- [ ] **Step 4: Correr el test para ver que pasa**

Run: `npm test -- login/page`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/login/page.tsx app/login/page.test.tsx
git commit -m "feat: single Ingresar button, redirect by server-decided role"
```

---

## Task 5: `prisma/seed.ts` + README — lista de encargados (whitelist) y credenciales de demo

**Files:**
- Modify: `prisma/seed.ts`
- Modify: `README.md`

**Interfaces:**
- Consumes: nada nuevo.
- Produces: usuarios pre-registrados que constituyen la whitelist de encargados. Los RUTs ya están en formato canónico y con DV válido (`11111111-1` DV=1, `22222222-2` DV=2). El objetivo de esta tarea es dejar la whitelist explícita/comentada y documentar los RUTs de demo. No borra los 128 consultorios.

- [ ] **Step 1: Modificar `prisma/seed.ts`** para dejar explícita la lista de encargados

Replace the two `prisma.usuario.create(...)` calls (the block that seeds the demo `Usuario` rows) with:

```ts
  // Postulante de demostración (rol POSTULANTE por defecto).
  await prisma.usuario.create({
    data: { rut: '11111111-1', nombre: 'Postulante de Prueba', rol: 'POSTULANTE' },
  })

  // Whitelist de encargados: SOLO estos RUTs obtienen rol ENCARGADO. El login
  // nunca crea encargados; deriva el rol de estas filas pre-registradas.
  const encargados = [{ rut: '22222222-2', nombre: 'Encargado de Prueba' }]
  for (const e of encargados) {
    await prisma.usuario.create({ data: { rut: e.rut, nombre: e.nombre, rol: 'ENCARGADO' } })
  }
```

- [ ] **Step 2: Documentar las credenciales de demo en `README.md`**

Add this section to `README.md`, right after the "Puesta en marcha" section (before "## Tests"):

```markdown
## Credenciales de demostración

El login es una ClaveÚnica **simulada**: se ingresa con RUT + nombre (sin
contraseña). El rol lo decide el servidor según la lista fija del seed
(`prisma/seed.ts`), no el usuario.

- **Encargado:** RUT `22.222.222-2` (cualquier nombre) → abre el panel del encargado.
- **Postulante:** cualquier RUT chileno válido distinto (ej. `11.111.111-1`, o el tuyo)
  → se crea/ingresa como postulante.

Para agregar más encargados, añade su RUT a la lista `encargados` en `prisma/seed.ts`
y vuelve a ejecutar `npx prisma db seed`.
```

- [ ] **Step 3: Aplicar el seed y verificar la whitelist**

```bash
npx prisma db seed
npx tsx -e "import { prisma } from './lib/db/prisma'; (async () => { const e = await prisma.usuario.findUnique({ where: { rut: '22222222-2' } }); console.log('encargado:', e?.rol); const c = await prisma.consultorio.count(); console.log('consultorios:', c); process.exit(0) })()"
```

Expected: `encargado: ENCARGADO` y `consultorios: 128`.

- [ ] **Step 4: Commit**

```bash
git add prisma/seed.ts README.md
git commit -m "feat: make encargado whitelist explicit in seed, document demo RUTs"
```

---

## Task 6: Verificación end-to-end

**Files:**
- Create: `docs/superpowers/plans/2026-07-05-login-endurecido-verification.md`

- [ ] **Step 1: Suite completa de tests + typecheck**

```bash
npm test
npx tsc --noEmit
```

Expected: todos los archivos de test en verde (los 70 previos + los nuevos de `rut`, `session` ampliado, `authService` ampliado, `api/auth/login`); `tsc` sin errores.

- [ ] **Step 2: Confirmar baseline de datos**

```bash
npx tsx -e "import { prisma } from './lib/db/prisma'; prisma.consultorio.count().then(c => { console.log('consultorios:', c); process.exit(0) })"
```

Expected: `128`.

- [ ] **Step 3: Recorrer el login real contra la app corriendo**

> Nota: `npm test` (Step 1) vacía la tabla `Usuario`, borrando al encargado del
> seed. Hay que re-sembrar ANTES de este recorrido para restaurar la whitelist.

```bash
npx prisma db seed
npm run dev &
# Encargado pre-registrado (RUT con puntos → debe normalizarse y entrar como ENCARGADO)
curl -s -c /tmp/enc.txt -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' -d '{"rut":"22.222.222-2","nombre":"x"}'
# Intento de escalar privilegios: cliente manda rol=ENCARGADO con un RUT nuevo → debe quedar POSTULANTE
curl -s -c /tmp/esc.txt -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' -d '{"rut":"12.345.678-5","nombre":"Ana","rol":"ENCARGADO"}'
# RUT inválido → 400
curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' -d '{"rut":"10.000.000-1","nombre":"Ana"}'
# El encargado accede al panel; el escalador NO
curl -s -o /dev/null -w "encargado /encargado: %{http_code}\n" -b /tmp/enc.txt -D - http://localhost:3000/encargado | grep -iE "location|encargado /encargado"
curl -s -b /tmp/esc.txt -o /dev/null -w "escalador /api/encargado: %{http_code}\n" http://localhost:3000/api/encargado/postulaciones
```

Confirmar: el encargado responde `200` en `/encargado`; el "escalador" recibe `401` en `/api/encargado/postulaciones` (quedó POSTULANTE); el RUT inválido responde `400`.

- [ ] **Step 4: Confirmar seed intacto y detener el servidor**

```bash
npx tsx -e "import { prisma } from './lib/db/prisma'; prisma.consultorio.count().then(c => { console.log('consultorios:', c); process.exit(0) })"
lsof -ti:3000 | xargs kill
```

Expected: `128`; puerto 3000 libre.

- [ ] **Step 5: Registrar y commit**

Escribir `docs/superpowers/plans/2026-07-05-login-endurecido-verification.md` resumiendo el pase (mismos encabezados que la verificación de Fase 2: entorno, resultados por paso, conclusión). Luego:

```bash
git add -A
git commit -m "docs: record login endurecido end-to-end verification pass"
```

---

## Self-Review Notes

- **Cobertura de la spec:**
  - "El rol lo decide el servidor" → Task 2 (`loginSimulado` sin `rol`) + Task 3 (ruta ignora `rol` del cliente).
  - "Validación de RUT (módulo 11)" → Task 0 (`rutEsValido`) + Task 3 (400).
  - "Normalización de RUT canónica" → Task 0 (`normalizarRut`) + Task 2 (lookup normalizado).
  - "Expiración de sesión del lado del servidor" → Task 1 (`exp` en el token firmado).
  - "Encargados pre-registrados en el seed" → Task 5.
  - "Un solo flujo de login, redirección por rol real" → Task 4.
  - "No borrar los 128 consultorios" → respetado (ningún test toca `consultorio`; Task 5/6 lo verifican).
  - **Orden de la verificación:** `npm test` (Task 6 Step 1) vacía `Usuario`; por eso Task 6 Step 3 re-siembra (`npx prisma db seed`) antes del recorrido con `curl`, para que el encargado de la whitelist exista.
  - Impacto en existente (`22222222-2` en el seed; guards sin cambio de interfaz) → cubierto en Task 5 y verificado en Task 6.
- **Sin placeholders:** cada paso trae código o comandos ejecutables reales.
- **Consistencia de tipos:** `SessionPayload = { usuarioId, rol, exp }` y `createSessionToken({ usuarioId, rol }, nowMs?)` se definen en Task 1 y se consumen igual en Task 3 y en los tests; `loginSimulado({ rut, nombre })` se define en Task 2 y se consume igual en Task 3; `normalizarRut`/`rutEsValido` (Task 0) se usan con las mismas firmas en Tasks 2 y 3.
- **RUTs de prueba verificados (módulo 11):** `11111111-1`✓, `22222222-2`✓, `12345678-5`✓, `6000000-K`✓ válidos; `10000000-1`✗, `11111111-2`✗ inválidos.
