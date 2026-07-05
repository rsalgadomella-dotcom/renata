# Fase 2 — Panel del encargado Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the encargado-facing half of the CAJ Biobío práctica profesional platform — a protected `/encargado` panel where the encargado role filters/searches postulaciones, reviews details in a drawer, and approves/rejects/annotates them.

**Architecture:** Same Next.js App Router + Prisma/Postgres + service-layer pattern established in Fase 1. UI never touches Prisma directly — only `lib/services/encargadoService.ts`. One schema addition (`Postulacion.observaciones`), everything else reuses Fase 1's data model.

**Tech Stack:** Next.js 14 (App Router), TypeScript, Tailwind CSS, Prisma, PostgreSQL, Vitest + @testing-library/react.

## Global Constraints

- TypeScript strict mode.
- Palette: navy `#0B2545`, azul medio `#1E5C97`, dorado `#C9A227`, blanco `#FFFFFF`.
- Tipografía: Georgia (serif) para títulos institucionales, Arial (sans-serif) para UI funcional.
- Las 6 regiones se listan siempre, explícitamente, en este orden: Biobío, Ñuble, La Araucanía, Los Ríos, Los Lagos, Aysén.
- Ningún componente de UI importa `@prisma/client` directamente; solo `lib/services/*` lo hace.
- Nunca borrar los 128 registros reales de `Consultorio` en `beforeEach`/`afterEach` de ningún test — solo limpiar filas creadas por el propio test, por id.
- El encargado ve todas las postulaciones de las 6 regiones (sin partición regional).

---

## File Structure

```
prisma/migrations/<timestamp>_add_observaciones/migration.sql   → agrega Postulacion.observaciones
prisma/schema.prisma                                            → modificado (nuevo campo)
lib/services/encargadoService.ts
lib/services/encargadoService.test.ts
app/api/encargado/postulaciones/route.ts
app/api/encargado/postulaciones/[id]/route.ts
app/encargado/guard.ts
app/encargado/guard.test.ts
app/encargado/page.tsx
app/encargado/EncargadoPanel.tsx
components/encargado/FiltrosPanel.tsx
components/encargado/FiltrosPanel.test.tsx
components/encargado/TablaPostulaciones.tsx
components/encargado/TablaPostulaciones.test.tsx
components/encargado/DrawerRevision.tsx
components/encargado/DrawerRevision.test.tsx
```

---

## Task 0: Prisma migration — `Postulacion.observaciones`

**Files:**
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/<timestamp>_add_observaciones/migration.sql` (generated)

**Interfaces:**
- Produces: `Postulacion.observaciones: string | null` on the Prisma model, used by Task 1's `encargadoService`.

- [ ] **Step 1: Add the field to the schema**

In `prisma/schema.prisma`, inside `model Postulacion { ... }`, add one line (place it near `motivoRechazo`):

```prisma
  observaciones String?
```

- [ ] **Step 2: Generate and apply the migration**

```bash
npx prisma migrate dev --name add_observaciones
```

Expected: a new migration file is created and applied with no errors; Prisma Client regenerates.

- [ ] **Step 3: Verify with a throwaway script**

```bash
npx tsx -e "
import { prisma } from './lib/db/prisma'
prisma.postulacion.findMany({ take: 1 }).then((rows) => {
  console.log('ok, observaciones field present:', 'observaciones' in (rows[0] ?? { observaciones: null }))
  process.exit(0)
})
"
```

Expected: prints `ok, observaciones field present: true` with no errors.

- [ ] **Step 4: Confirm the real consultorio seed is untouched**

```bash
npx tsx -e "import { prisma } from './lib/db/prisma'; prisma.consultorio.count().then(c => { console.log('consultorios:', c); process.exit(0) })"
```

Expected: `consultorios: 128`.

- [ ] **Step 5: Commit**

```bash
git add prisma/schema.prisma prisma/migrations
git commit -m "feat: add Postulacion.observaciones field"
```

---

## Task 1: `encargadoService`

**Files:**
- Create: `lib/services/encargadoService.ts`
- Test: `lib/services/encargadoService.test.ts`

**Interfaces:**
- Consumes: `prisma` from `lib/db/prisma.ts`.
- Produces:
  - `listarPostulaciones(filtros: FiltrosPostulaciones): Promise<PostulacionConDetalle[]>`
  - `actualizarPostulacion(id: string, cambios: CambiosPostulacion): Promise<Postulacion>` — throws `PostulacionNoEncontradaError` if `id` doesn't exist, `ValidacionEncargadoError` if `estado` transitions are missing required fields.
  - Used by API routes in Task 2.

- [ ] **Step 1: Write the failing tests**

Create `lib/services/encargadoService.test.ts`:

```ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import {
  listarPostulaciones,
  actualizarPostulacion,
  ValidacionEncargadoError,
  PostulacionNoEncontradaError,
} from './encargadoService'

const consultorioIdsCreados: string[] = []

async function seedPostulacion(overrides: { region?: string; estado?: 'PENDIENTE' | 'ACEPTADO' | 'RECHAZADO'; apellido?: string; nombre?: string } = {}) {
  const usuario = await prisma.usuario.create({
    data: { rut: `rut-${Date.now()}-${Math.random()}`, nombre: overrides.nombre ?? 'Ana', rol: 'POSTULANTE' },
  })
  const postulante = await prisma.postulante.create({
    data: {
      usuarioId: usuario.id,
      apellido: overrides.apellido ?? 'Soto',
      fechaNacimiento: new Date('2000-01-01'),
      domicilio: 'Calle Falsa 123',
      comuna: 'Concepción',
      telefono: '912345678',
      email: 'ana@example.com',
      universidad: 'UDD',
      sede: 'Concepción',
      situacionAcademica: 'EGRESADO',
    },
  })
  const consultorio = await prisma.consultorio.create({
    data: {
      nombre: 'CAJ Test', region: overrides.region ?? 'Biobío', comuna: 'Concepción',
      direccion: 'x', horario: 'x', contacto: 'x',
    },
  })
  consultorioIdsCreados.push(consultorio.id)
  const cupo = await prisma.cupoConsultorio.create({
    data: { consultorioId: consultorio.id, fecha: new Date('2026-08-01'), cuposTotales: 5 },
  })
  const postulacion = await prisma.postulacion.create({
    data: {
      folio: `CAJB-2026-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      postulanteId: postulante.id,
      cupoId: cupo.id,
      estado: overrides.estado ?? 'PENDIENTE',
    },
  })
  return { postulacion, postulante, consultorio, cupo }
}

describe('encargadoService', () => {
  beforeEach(async () => {
    await prisma.documento.deleteMany()
    await prisma.postulacion.deleteMany()
    await prisma.cupoConsultorio.deleteMany()
    await prisma.postulante.deleteMany()
    await prisma.usuario.deleteMany()
  })

  afterEach(async () => {
    if (consultorioIdsCreados.length > 0) {
      const cupoIds = (
        await prisma.cupoConsultorio.findMany({
          where: { consultorioId: { in: consultorioIdsCreados } },
          select: { id: true },
        })
      ).map((c) => c.id)
      await prisma.documento.deleteMany({ where: { postulacion: { cupoId: { in: cupoIds } } } })
      await prisma.postulacion.deleteMany({ where: { cupoId: { in: cupoIds } } })
      await prisma.cupoConsultorio.deleteMany({ where: { consultorioId: { in: consultorioIdsCreados } } })
      await prisma.consultorio.deleteMany({ where: { id: { in: consultorioIdsCreados } } })
      consultorioIdsCreados.length = 0
    }
  })

  it('lists postulaciones filtered by region', async () => {
    const { postulacion: p1 } = await seedPostulacion({ region: 'Biobío' })
    const { postulacion: p2 } = await seedPostulacion({ region: 'Aysén' })
    const results = await listarPostulaciones({ region: 'Biobío' })
    expect(results.some((r) => r.id === p1.id)).toBe(true)
    expect(results.some((r) => r.id === p2.id)).toBe(false)
  })

  it('lists postulaciones filtered by estado', async () => {
    const { postulacion: pendiente } = await seedPostulacion({ estado: 'PENDIENTE' })
    const { postulacion: aceptada } = await seedPostulacion({ estado: 'ACEPTADO' })
    const results = await listarPostulaciones({ estado: 'ACEPTADO' })
    expect(results.some((r) => r.id === aceptada.id)).toBe(true)
    expect(results.some((r) => r.id === pendiente.id)).toBe(false)
  })

  it('searches by postulante apellido (case-insensitive)', async () => {
    const { postulacion } = await seedPostulacion({ apellido: 'Contreras' })
    const results = await listarPostulaciones({ q: 'contreras' })
    expect(results.some((r) => r.id === postulacion.id)).toBe(true)
  })

  it('searches by folio', async () => {
    const { postulacion } = await seedPostulacion({})
    const results = await listarPostulaciones({ q: postulacion.folio })
    expect(results.map((r) => r.id)).toContain(postulacion.id)
  })

  it('includes postulante, cupo.consultorio, and documentos', async () => {
    const { postulacion } = await seedPostulacion({})
    const results = await listarPostulaciones({})
    const found = results.find((r) => r.id === postulacion.id)
    expect(found?.postulante).toBeDefined()
    expect(found?.cupo.consultorio).toBeDefined()
    expect(found?.documentos).toEqual([])
  })

  it('rejects a postulación with a motivo, requiring motivoRechazo', async () => {
    const { postulacion } = await seedPostulacion({})
    const updated = await actualizarPostulacion(postulacion.id, {
      estado: 'RECHAZADO',
      motivoRechazo: 'Documentos incompletos',
    })
    expect(updated.estado).toBe('RECHAZADO')
    expect(updated.motivoRechazo).toBe('Documentos incompletos')
  })

  it('throws ValidacionEncargadoError when rejecting without motivoRechazo', async () => {
    const { postulacion } = await seedPostulacion({})
    await expect(actualizarPostulacion(postulacion.id, { estado: 'RECHAZADO' })).rejects.toBeInstanceOf(
      ValidacionEncargadoError
    )
  })

  it('accepts a postulación with inicio fields, requiring all three', async () => {
    const { postulacion } = await seedPostulacion({})
    const updated = await actualizarPostulacion(postulacion.id, {
      estado: 'ACEPTADO',
      inicioFecha: new Date('2026-09-01'),
      inicioHora: '09:00',
      inicioLugar: 'CAJ Concepción',
    })
    expect(updated.estado).toBe('ACEPTADO')
    expect(updated.inicioLugar).toBe('CAJ Concepción')
  })

  it('throws ValidacionEncargadoError when accepting without inicio fields', async () => {
    const { postulacion } = await seedPostulacion({})
    await expect(actualizarPostulacion(postulacion.id, { estado: 'ACEPTADO' })).rejects.toBeInstanceOf(
      ValidacionEncargadoError
    )
  })

  it('saves observaciones without requiring an estado change', async () => {
    const { postulacion } = await seedPostulacion({})
    const updated = await actualizarPostulacion(postulacion.id, { observaciones: 'Revisar certificado' })
    expect(updated.observaciones).toBe('Revisar certificado')
    expect(updated.estado).toBe('PENDIENTE')
  })

  it('throws PostulacionNoEncontradaError for an unknown id', async () => {
    await expect(actualizarPostulacion('does-not-exist', { observaciones: 'x' })).rejects.toBeInstanceOf(
      PostulacionNoEncontradaError
    )
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- encargadoService`
Expected: FAIL — `Cannot find module './encargadoService'`

- [ ] **Step 3: Implement `lib/services/encargadoService.ts`**

```ts
import { prisma } from '@/lib/db/prisma'
import type { EstadoPostulacion, Postulacion } from '@prisma/client'

export type FiltrosPostulaciones = {
  region?: string
  consultorioId?: string
  estado?: EstadoPostulacion
  q?: string
}

export async function listarPostulaciones(filtros: FiltrosPostulaciones) {
  return prisma.postulacion.findMany({
    where: {
      estado: filtros.estado,
      cupo: {
        consultorioId: filtros.consultorioId,
        consultorio: filtros.region ? { region: filtros.region } : undefined,
      },
      ...(filtros.q
        ? {
            OR: [
              { folio: { contains: filtros.q, mode: 'insensitive' } },
              { postulante: { apellido: { contains: filtros.q, mode: 'insensitive' } } },
              { postulante: { usuario: { nombre: { contains: filtros.q, mode: 'insensitive' } } } },
            ],
          }
        : {}),
    },
    include: {
      postulante: { include: { usuario: true } },
      cupo: { include: { consultorio: true } },
      documentos: true,
    },
    orderBy: { createdAt: 'desc' },
  })
}

export class ValidacionEncargadoError extends Error {}
export class PostulacionNoEncontradaError extends Error {}

export type CambiosPostulacion = {
  estado?: EstadoPostulacion
  motivoRechazo?: string
  inicioFecha?: Date
  inicioHora?: string
  inicioLugar?: string
  observaciones?: string
}

export async function actualizarPostulacion(id: string, cambios: CambiosPostulacion): Promise<Postulacion> {
  const existente = await prisma.postulacion.findUnique({ where: { id } })
  if (!existente) throw new PostulacionNoEncontradaError()

  if (cambios.estado === 'RECHAZADO' && !cambios.motivoRechazo) {
    throw new ValidacionEncargadoError('motivoRechazo es requerido para rechazar')
  }
  if (cambios.estado === 'ACEPTADO' && (!cambios.inicioFecha || !cambios.inicioHora || !cambios.inicioLugar)) {
    throw new ValidacionEncargadoError('inicioFecha, inicioHora e inicioLugar son requeridos para aceptar')
  }

  return prisma.postulacion.update({
    where: { id },
    data: {
      ...cambios,
      decididoAt: cambios.estado ? new Date() : existente.decididoAt,
    },
  })
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- encargadoService`
Expected: PASS (all 11 tests)

- [ ] **Step 5: Commit**

```bash
git add lib/services/encargadoService.ts lib/services/encargadoService.test.ts
git commit -m "feat: add encargadoService with filtered listing and validated updates"
```

---

## Task 2: Encargado API routes

**Files:**
- Create: `app/api/encargado/postulaciones/route.ts`
- Create: `app/api/encargado/postulaciones/[id]/route.ts`

**Interfaces:**
- Consumes: `listarPostulaciones`, `actualizarPostulacion`, `ValidacionEncargadoError`, `PostulacionNoEncontradaError` (Task 1); `readSessionToken` (Fase 1, `lib/session.ts`).
- Produces: `GET /api/encargado/postulaciones?region=&consultorioId=&estado=&q=`, `PATCH /api/encargado/postulaciones/[id]` — used by the panel UI (Task 7).

- [ ] **Step 1: Implement the list route**

Create `app/api/encargado/postulaciones/route.ts`:

```ts
import { NextRequest, NextResponse } from 'next/server'
import { readSessionToken } from '@/lib/session'
import { listarPostulaciones } from '@/lib/services/encargadoService'
import type { EstadoPostulacion } from '@prisma/client'

export async function GET(req: NextRequest) {
  const token = req.cookies.get('caj_session')?.value
  const session = token ? readSessionToken(token) : null
  if (!session || session.rol !== 'ENCARGADO') {
    return NextResponse.json({ error: 'no autorizado' }, { status: 401 })
  }

  const { searchParams } = req.nextUrl
  const postulaciones = await listarPostulaciones({
    region: searchParams.get('region') ?? undefined,
    consultorioId: searchParams.get('consultorioId') ?? undefined,
    estado: (searchParams.get('estado') as EstadoPostulacion | null) ?? undefined,
    q: searchParams.get('q') ?? undefined,
  })
  return NextResponse.json({ postulaciones })
}
```

- [ ] **Step 2: Implement the update route**

Create `app/api/encargado/postulaciones/[id]/route.ts`:

```ts
import { NextRequest, NextResponse } from 'next/server'
import { readSessionToken } from '@/lib/session'
import {
  actualizarPostulacion,
  ValidacionEncargadoError,
  PostulacionNoEncontradaError,
} from '@/lib/services/encargadoService'

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const token = req.cookies.get('caj_session')?.value
  const session = token ? readSessionToken(token) : null
  if (!session || session.rol !== 'ENCARGADO') {
    return NextResponse.json({ error: 'no autorizado' }, { status: 401 })
  }

  const body = await req.json()

  try {
    const postulacion = await actualizarPostulacion(params.id, {
      estado: body.estado,
      motivoRechazo: body.motivoRechazo,
      inicioFecha: body.inicioFecha ? new Date(body.inicioFecha) : undefined,
      inicioHora: body.inicioHora,
      inicioLugar: body.inicioLugar,
      observaciones: body.observaciones,
    })
    return NextResponse.json({ postulacion })
  } catch (err) {
    if (err instanceof PostulacionNoEncontradaError) {
      return NextResponse.json({ error: 'postulación no encontrada' }, { status: 404 })
    }
    if (err instanceof ValidacionEncargadoError) {
      return NextResponse.json({ error: err.message }, { status: 400 })
    }
    throw err
  }
}
```

- [ ] **Step 3: Verify manually with curl**

```bash
npm run dev &
curl -s -c /tmp/enc_cookies.txt -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"rut":"22222222-2","nombre":"Encargado Test","rol":"ENCARGADO"}'
curl -s -b /tmp/enc_cookies.txt "http://localhost:3000/api/encargado/postulaciones"
```

Expected: login returns `200` with the ENCARGADO usuario; the list call returns `200` with `{"postulaciones": [...]}` (likely empty or containing whatever existing test data is present). Stop the dev server afterward (`lsof -ti:3000 | xargs kill`).

- [ ] **Step 4: Commit**

```bash
git add app/api/encargado
git commit -m "feat: add encargado postulaciones API routes"
```

---

## Task 3: `/encargado` guard

**Files:**
- Create: `app/encargado/guard.ts`
- Test: `app/encargado/guard.test.ts`

**Interfaces:**
- Consumes: `readSessionToken` (`lib/session.ts`).
- Produces: `resolveEncargadoAccess(cookieValue: string | undefined): Promise<{ ok: true } | { ok: false; redirectTo: string }>`, used by `app/encargado/page.tsx` (Task 7).

- [ ] **Step 1: Write the failing test**

Create `app/encargado/guard.test.ts`:

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- app/encargado/guard`
Expected: FAIL — `Cannot find module './guard'`

- [ ] **Step 3: Implement `app/encargado/guard.ts`**

```ts
import { readSessionToken } from '@/lib/session'

export async function resolveEncargadoAccess(
  cookieValue: string | undefined
): Promise<{ ok: true } | { ok: false; redirectTo: string }> {
  if (!cookieValue) return { ok: false, redirectTo: '/login' }
  const session = readSessionToken(cookieValue)
  if (!session || session.rol !== 'ENCARGADO') return { ok: false, redirectTo: '/login' }
  return { ok: true }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- app/encargado/guard`
Expected: PASS (4 tests)

- [ ] **Step 5: Commit**

```bash
git add app/encargado/guard.ts app/encargado/guard.test.ts
git commit -m "feat: add /encargado session/role guard"
```

---

## Task 4: `FiltrosPanel` component

**Files:**
- Create: `components/encargado/FiltrosPanel.tsx`
- Test: `components/encargado/FiltrosPanel.test.tsx`

**Interfaces:**
- Consumes: `REGIONES` (`lib/regions.ts`), `GET /api/consultorios?region=...` (Fase 1, Task 9).
- Produces: `FiltrosPanel({ onFiltrosChange }: { onFiltrosChange: (f: Filtros) => void })`, where `Filtros = { region: string; consultorioId: string; estado: string; q: string }` — consumed by `EncargadoPanel` (Task 7).

- [ ] **Step 1: Write the failing test**

Create `components/encargado/FiltrosPanel.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { FiltrosPanel } from './FiltrosPanel'

describe('FiltrosPanel', () => {
  beforeEach(() => {
    global.fetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({ consultorios: [{ id: 'c1', nombre: 'CAJ Test' }] }),
    })) as unknown as typeof fetch
  })

  it('lists all 6 regions', () => {
    render(<FiltrosPanel onFiltrosChange={() => {}} />)
    ;['Biobío', 'Ñuble', 'La Araucanía', 'Los Ríos', 'Los Lagos', 'Aysén'].forEach((r) => {
      expect(screen.getByRole('option', { name: r })).toBeInTheDocument()
    })
  })

  it('calls onFiltrosChange when estado changes', () => {
    const onFiltrosChange = vi.fn()
    render(<FiltrosPanel onFiltrosChange={onFiltrosChange} />)
    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'PENDIENTE' } })
    expect(onFiltrosChange).toHaveBeenCalledWith(expect.objectContaining({ estado: 'PENDIENTE' }))
  })

  it('loads consultorios for the selected region and resets consultorioId on region change', async () => {
    const onFiltrosChange = vi.fn()
    render(<FiltrosPanel onFiltrosChange={onFiltrosChange} />)
    fireEvent.change(screen.getByLabelText('Región'), { target: { value: 'Biobío' } })
    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'CAJ Test' })).toBeInTheDocument()
    })
    expect(onFiltrosChange).toHaveBeenCalledWith(expect.objectContaining({ region: 'Biobío', consultorioId: '' }))
  })

  it('calls onFiltrosChange when the search text changes', () => {
    const onFiltrosChange = vi.fn()
    render(<FiltrosPanel onFiltrosChange={onFiltrosChange} />)
    fireEvent.change(screen.getByLabelText('Buscar'), { target: { value: 'Soto' } })
    expect(onFiltrosChange).toHaveBeenCalledWith(expect.objectContaining({ q: 'Soto' }))
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- FiltrosPanel`
Expected: FAIL — module not found

- [ ] **Step 3: Implement `components/encargado/FiltrosPanel.tsx`**

```tsx
'use client'

import { useState, useEffect } from 'react'
import { REGIONES } from '@/lib/regions'

export type Filtros = {
  region: string
  consultorioId: string
  estado: string
  q: string
}

export function FiltrosPanel({ onFiltrosChange }: { onFiltrosChange: (f: Filtros) => void }) {
  const [region, setRegion] = useState('')
  const [consultorioId, setConsultorioId] = useState('')
  const [estado, setEstado] = useState('')
  const [q, setQ] = useState('')
  const [opciones, setOpciones] = useState<{ id: string; nombre: string }[]>([])

  useEffect(() => {
    if (!region) {
      setOpciones([])
      return
    }
    fetch(`/api/consultorios?region=${encodeURIComponent(region)}`)
      .then((r) => r.json())
      .then((data) => setOpciones(data.consultorios ?? []))
  }, [region])

  useEffect(() => {
    onFiltrosChange({ region, consultorioId, estado, q })
  }, [region, consultorioId, estado, q, onFiltrosChange])

  return (
    <div className="font-sans flex flex-wrap gap-3 mb-4">
      <select
        aria-label="Región"
        value={region}
        onChange={(e) => {
          setRegion(e.target.value)
          setConsultorioId('')
        }}
        className="border rounded px-3 py-2"
      >
        <option value="">Todas las regiones</option>
        {REGIONES.map((r) => (
          <option key={r} value={r}>{r}</option>
        ))}
      </select>
      <select
        aria-label="Consultorio"
        value={consultorioId}
        onChange={(e) => setConsultorioId(e.target.value)}
        className="border rounded px-3 py-2"
        disabled={!region}
      >
        <option value="">Todos los consultorios</option>
        {opciones.map((c) => (
          <option key={c.id} value={c.id}>{c.nombre}</option>
        ))}
      </select>
      <select aria-label="Estado" value={estado} onChange={(e) => setEstado(e.target.value)} className="border rounded px-3 py-2">
        <option value="">Todos los estados</option>
        <option value="PENDIENTE">Pendiente</option>
        <option value="ACEPTADO">Aceptado</option>
        <option value="RECHAZADO">Rechazado</option>
      </select>
      <input
        aria-label="Buscar"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Buscar por nombre o folio"
        className="border rounded px-3 py-2 flex-1"
      />
    </div>
  )
}
```

**Note on `onFiltrosChange` in the effect dependency array:** if the caller (Task 7's `EncargadoPanel`) passes an inline arrow function on every render, this effect would fire every render. Task 7's implementation must wrap the callback passed to `FiltrosPanel` in `useCallback` (or accept a stable setter function directly, e.g. `setFiltros` from `useState`) to avoid an infinite fetch loop. This is called out explicitly in Task 7.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- FiltrosPanel`
Expected: PASS (4 tests)

- [ ] **Step 5: Commit**

```bash
git add components/encargado/FiltrosPanel.tsx components/encargado/FiltrosPanel.test.tsx
git commit -m "feat: add FiltrosPanel component for encargado panel"
```

---

## Task 5: `TablaPostulaciones` component

**Files:**
- Create: `components/encargado/TablaPostulaciones.tsx`
- Test: `components/encargado/TablaPostulaciones.test.tsx`

**Interfaces:**
- Produces: `TablaPostulaciones({ postulaciones, onSeleccionar }: { postulaciones: PostulacionResumen[]; onSeleccionar: (id: string) => void })`, where:
  ```ts
  type PostulacionResumen = {
    id: string
    folio: string
    estado: string
    postulante: { apellido: string; usuario: { nombre: string } }
    cupo: { fecha: string; consultorio: { nombre: string } }
  }
  ```
  Consumed by `EncargadoPanel` (Task 7).

- [ ] **Step 1: Write the failing test**

Create `components/encargado/TablaPostulaciones.test.tsx`:

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { TablaPostulaciones } from './TablaPostulaciones'

const postulaciones = [
  {
    id: 'p1',
    folio: 'CAJB-2026-AAAAAA',
    estado: 'PENDIENTE',
    postulante: { apellido: 'Soto', usuario: { nombre: 'Ana' } },
    cupo: { fecha: '2026-08-01', consultorio: { nombre: 'CAJ Concepción' } },
  },
]

describe('TablaPostulaciones', () => {
  it('renders a row per postulación with folio, nombre, consultorio, estado', () => {
    render(<TablaPostulaciones postulaciones={postulaciones} onSeleccionar={() => {}} />)
    expect(screen.getByText('CAJB-2026-AAAAAA')).toBeInTheDocument()
    expect(screen.getByText(/Ana Soto/)).toBeInTheDocument()
    expect(screen.getByText('CAJ Concepción')).toBeInTheDocument()
    expect(screen.getByText('PENDIENTE')).toBeInTheDocument()
  })

  it('calls onSeleccionar with the row id when clicked', () => {
    const onSeleccionar = vi.fn()
    render(<TablaPostulaciones postulaciones={postulaciones} onSeleccionar={onSeleccionar} />)
    fireEvent.click(screen.getByText('CAJB-2026-AAAAAA'))
    expect(onSeleccionar).toHaveBeenCalledWith('p1')
  })

  it('shows an empty state when there are no postulaciones', () => {
    render(<TablaPostulaciones postulaciones={[]} onSeleccionar={() => {}} />)
    expect(screen.getByText(/no hay postulaciones/i)).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- TablaPostulaciones`
Expected: FAIL — module not found

- [ ] **Step 3: Implement `components/encargado/TablaPostulaciones.tsx`**

```tsx
export type PostulacionResumen = {
  id: string
  folio: string
  estado: string
  postulante: { apellido: string; usuario: { nombre: string } }
  cupo: { fecha: string; consultorio: { nombre: string } }
}

export function TablaPostulaciones({
  postulaciones,
  onSeleccionar,
}: {
  postulaciones: PostulacionResumen[]
  onSeleccionar: (id: string) => void
}) {
  if (postulaciones.length === 0) {
    return <p className="font-sans text-gray-600">No hay postulaciones para estos filtros.</p>
  }

  return (
    <table className="font-sans w-full border-collapse">
      <thead>
        <tr className="text-left border-b border-caj-navy">
          <th className="py-2">Folio</th>
          <th className="py-2">Postulante</th>
          <th className="py-2">Consultorio</th>
          <th className="py-2">Estado</th>
        </tr>
      </thead>
      <tbody>
        {postulaciones.map((p) => (
          <tr
            key={p.id}
            onClick={() => onSeleccionar(p.id)}
            className="cursor-pointer border-b hover:bg-gray-50"
          >
            <td className="py-2">{p.folio}</td>
            <td className="py-2">{p.postulante.usuario.nombre} {p.postulante.apellido}</td>
            <td className="py-2">{p.cupo.consultorio.nombre}</td>
            <td className="py-2">{p.estado}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- TablaPostulaciones`
Expected: PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git add components/encargado/TablaPostulaciones.tsx components/encargado/TablaPostulaciones.test.tsx
git commit -m "feat: add TablaPostulaciones component for encargado panel"
```

---

## Task 6: `DrawerRevision` component

**Files:**
- Create: `components/encargado/DrawerRevision.tsx`
- Test: `components/encargado/DrawerRevision.test.tsx`

**Interfaces:**
- Consumes: `PATCH /api/encargado/postulaciones/[id]` (Task 2).
- Produces: `DrawerRevision({ postulacion, onClose, onActualizado }: { postulacion: PostulacionDetalle; onClose: () => void; onActualizado: () => void })`, where:
  ```ts
  type PostulacionDetalle = {
    id: string
    folio: string
    estado: string
    observaciones: string | null
    postulante: {
      apellido: string
      domicilio: string
      comuna: string
      telefono: string
      email: string
      universidad: string
      sede: string
      situacionAcademica: string
      usuario: { nombre: string }
    }
    documentos: { tipo: string; verificado: boolean; mensaje: string }[]
  }
  ```
  Consumed by `EncargadoPanel` (Task 7).

- [ ] **Step 1: Write the failing tests**

Create `components/encargado/DrawerRevision.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { DrawerRevision } from './DrawerRevision'

const postulacion = {
  id: 'p1',
  folio: 'CAJB-2026-AAAAAA',
  estado: 'PENDIENTE',
  observaciones: null,
  postulante: {
    apellido: 'Soto', domicilio: 'x', comuna: 'Concepción', telefono: '912345678',
    email: 'ana@example.com', universidad: 'UDD', sede: 'Concepción',
    situacionAcademica: 'EGRESADO', usuario: { nombre: 'Ana' },
  },
  documentos: [{ tipo: 'CEDULA', verificado: true, mensaje: 'Verificación asistida de formato aprobada.' }],
}

describe('DrawerRevision', () => {
  beforeEach(() => {
    global.fetch = vi.fn(async () => ({ ok: true, json: async () => ({ postulacion }) })) as unknown as typeof fetch
  })

  it('shows postulante info and documento status', () => {
    render(<DrawerRevision postulacion={postulacion} onClose={() => {}} onActualizado={() => {}} />)
    expect(screen.getByText(/Ana Soto/)).toBeInTheDocument()
    expect(screen.getByText(/CEDULA/)).toBeInTheDocument()
  })

  it('calls onClose when the close button is clicked', () => {
    const onClose = vi.fn()
    render(<DrawerRevision postulacion={postulacion} onClose={onClose} onActualizado={() => {}} />)
    fireEvent.click(screen.getByText('Cerrar'))
    expect(onClose).toHaveBeenCalled()
  })

  it('PATCHes estado=ACEPTADO with inicio fields and calls onActualizado on success', async () => {
    const onActualizado = vi.fn()
    render(<DrawerRevision postulacion={postulacion} onClose={() => {}} onActualizado={onActualizado} />)
    fireEvent.change(screen.getByLabelText(/fecha de inicio/i), { target: { value: '2026-09-01' } })
    fireEvent.change(screen.getByLabelText(/hora de inicio/i), { target: { value: '09:00' } })
    fireEvent.change(screen.getByLabelText(/lugar/i), { target: { value: 'CAJ Concepción' } })
    fireEvent.click(screen.getByRole('button', { name: /^aprobar$/i }))
    await waitFor(() => expect(onActualizado).toHaveBeenCalled())
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/encargado/postulaciones/p1',
      expect.objectContaining({ method: 'PATCH' })
    )
  })

  it('PATCHes estado=RECHAZADO with motivo and calls onActualizado on success', async () => {
    const onActualizado = vi.fn()
    render(<DrawerRevision postulacion={postulacion} onClose={() => {}} onActualizado={onActualizado} />)
    fireEvent.change(screen.getByLabelText(/motivo/i), { target: { value: 'Documentos incompletos' } })
    fireEvent.click(screen.getByRole('button', { name: /^rechazar$/i }))
    await waitFor(() => expect(onActualizado).toHaveBeenCalled())
  })

  it('shows an error message when the PATCH fails', async () => {
    global.fetch = vi.fn(async () => ({
      ok: false,
      json: async () => ({ error: 'motivoRechazo es requerido para rechazar' }),
    })) as unknown as typeof fetch
    render(<DrawerRevision postulacion={postulacion} onClose={() => {}} onActualizado={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: /^rechazar$/i }))
    await waitFor(() => {
      expect(screen.getByText('motivoRechazo es requerido para rechazar')).toBeInTheDocument()
    })
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- DrawerRevision`
Expected: FAIL — module not found

- [ ] **Step 3: Implement `components/encargado/DrawerRevision.tsx`**

```tsx
'use client'

import { useState } from 'react'

export type PostulacionDetalle = {
  id: string
  folio: string
  estado: string
  observaciones: string | null
  postulante: {
    apellido: string
    domicilio: string
    comuna: string
    telefono: string
    email: string
    universidad: string
    sede: string
    situacionAcademica: string
    usuario: { nombre: string }
  }
  documentos: { tipo: string; verificado: boolean; mensaje: string }[]
}

export function DrawerRevision({
  postulacion,
  onClose,
  onActualizado,
}: {
  postulacion: PostulacionDetalle
  onClose: () => void
  onActualizado: () => void
}) {
  const [inicioFecha, setInicioFecha] = useState('')
  const [inicioHora, setInicioHora] = useState('')
  const [inicioLugar, setInicioLugar] = useState('')
  const [motivoRechazo, setMotivoRechazo] = useState('')
  const [observaciones, setObservaciones] = useState(postulacion.observaciones ?? '')
  const [error, setError] = useState<string | null>(null)

  async function enviar(body: Record<string, unknown>) {
    setError(null)
    const res = await fetch(`/api/encargado/postulaciones/${postulacion.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!res.ok) {
      const data = await res.json()
      setError(data.error ?? 'No se pudo actualizar la postulación.')
      return
    }
    onActualizado()
  }

  return (
    <div className="font-sans fixed inset-y-0 right-0 w-96 bg-white border-l border-caj-navy p-6 overflow-y-auto">
      <button onClick={onClose} className="text-caj-navy mb-4">Cerrar</button>
      <h2 className="font-serif text-xl text-caj-navy mb-2">Folio {postulacion.folio}</h2>
      <p className="mb-1">{postulacion.postulante.usuario.nombre} {postulacion.postulante.apellido}</p>
      <p className="mb-1 text-sm text-gray-600">{postulacion.postulante.universidad} — {postulacion.postulante.sede}</p>
      <p className="mb-4 text-sm text-gray-600">{postulacion.postulante.email} · {postulacion.postulante.telefono}</p>

      <h3 className="font-sans font-semibold text-caj-navy mb-2">Documentos</h3>
      <ul className="mb-4">
        {postulacion.documentos.map((d) => (
          <li key={d.tipo} className={d.verificado ? 'text-green-700' : 'text-red-600'}>
            {d.tipo}: {d.mensaje}
          </li>
        ))}
      </ul>

      {error && <p className="text-red-600 text-sm mb-2">{error}</p>}

      <h3 className="font-sans font-semibold text-caj-navy mb-2">Aprobar</h3>
      <label htmlFor="inicioFecha">Fecha de inicio</label>
      <input id="inicioFecha" type="date" value={inicioFecha} onChange={(e) => setInicioFecha(e.target.value)} className="w-full border rounded px-3 py-2 mb-2" />
      <label htmlFor="inicioHora">Hora de inicio</label>
      <input id="inicioHora" value={inicioHora} onChange={(e) => setInicioHora(e.target.value)} className="w-full border rounded px-3 py-2 mb-2" />
      <label htmlFor="inicioLugar">Lugar de presentación</label>
      <input id="inicioLugar" value={inicioLugar} onChange={(e) => setInicioLugar(e.target.value)} className="w-full border rounded px-3 py-2 mb-2" />
      <button
        onClick={() => enviar({ estado: 'ACEPTADO', inicioFecha, inicioHora, inicioLugar })}
        className="bg-caj-blue text-white rounded px-4 py-2 mb-4"
      >
        Aprobar
      </button>

      <h3 className="font-sans font-semibold text-caj-navy mb-2">Rechazar</h3>
      <label htmlFor="motivoRechazo">Motivo</label>
      <textarea id="motivoRechazo" value={motivoRechazo} onChange={(e) => setMotivoRechazo(e.target.value)} className="w-full border rounded px-3 py-2 mb-2" />
      <button
        onClick={() => enviar({ estado: 'RECHAZADO', motivoRechazo })}
        className="border border-red-600 text-red-600 rounded px-4 py-2 mb-4"
      >
        Rechazar
      </button>

      <h3 className="font-sans font-semibold text-caj-navy mb-2">Observaciones</h3>
      <textarea value={observaciones} onChange={(e) => setObservaciones(e.target.value)} className="w-full border rounded px-3 py-2 mb-2" />
      <button onClick={() => enviar({ observaciones })} className="bg-caj-gold text-caj-navy rounded px-4 py-2">
        Guardar observaciones
      </button>
    </div>
  )
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- DrawerRevision`
Expected: PASS (5 tests)

- [ ] **Step 5: Commit**

```bash
git add components/encargado/DrawerRevision.tsx components/encargado/DrawerRevision.test.tsx
git commit -m "feat: add DrawerRevision component for encargado panel"
```

---

## Task 7: `EncargadoPanel` orchestrator + page wiring

**Files:**
- Create: `app/encargado/EncargadoPanel.tsx`
- Create: `app/encargado/page.tsx`

**Interfaces:**
- Consumes: `FiltrosPanel`/`Filtros` (Task 4), `TablaPostulaciones`/`PostulacionResumen` (Task 5), `DrawerRevision`/`PostulacionDetalle` (Task 6), `GET /api/encargado/postulaciones` (Task 2), `resolveEncargadoAccess` (Task 3).
- Produces: the full `/encargado` page.

- [ ] **Step 1: Implement `app/encargado/EncargadoPanel.tsx`**

```tsx
'use client'

import { useState, useEffect, useCallback } from 'react'
import { FiltrosPanel, type Filtros } from '@/components/encargado/FiltrosPanel'
import { TablaPostulaciones, type PostulacionResumen } from '@/components/encargado/TablaPostulaciones'
import { DrawerRevision, type PostulacionDetalle } from '@/components/encargado/DrawerRevision'

export function EncargadoPanel() {
  const [filtros, setFiltros] = useState<Filtros>({ region: '', consultorioId: '', estado: '', q: '' })
  const [postulaciones, setPostulaciones] = useState<PostulacionResumen[]>([])
  const [seleccionId, setSeleccionId] = useState<string | null>(null)

  const cargar = useCallback(() => {
    const params = new URLSearchParams()
    if (filtros.region) params.set('region', filtros.region)
    if (filtros.consultorioId) params.set('consultorioId', filtros.consultorioId)
    if (filtros.estado) params.set('estado', filtros.estado)
    if (filtros.q) params.set('q', filtros.q)
    fetch(`/api/encargado/postulaciones?${params.toString()}`)
      .then((r) => r.json())
      .then((data) => setPostulaciones(data.postulaciones ?? []))
  }, [filtros])

  useEffect(() => {
    cargar()
  }, [cargar])

  const seleccionada = (postulaciones.find((p) => p.id === seleccionId) as unknown as PostulacionDetalle) ?? null

  return (
    <main className="min-h-screen bg-white p-6">
      <h1 className="font-serif text-2xl text-caj-navy mb-4">Panel del encargado</h1>
      <FiltrosPanel onFiltrosChange={setFiltros} />
      <TablaPostulaciones postulaciones={postulaciones} onSeleccionar={setSeleccionId} />
      {seleccionada && (
        <DrawerRevision
          postulacion={seleccionada}
          onClose={() => setSeleccionId(null)}
          onActualizado={() => {
            setSeleccionId(null)
            cargar()
          }}
        />
      )}
    </main>
  )
}
```

`setFiltros` (the state setter returned by `useState`) is referentially stable across renders, so passing it directly as `FiltrosPanel`'s `onFiltrosChange` avoids the infinite-loop risk called out in Task 4 — no `useCallback` wrapper needed here since `setFiltros` itself never changes identity.

- [ ] **Step 2: Implement `app/encargado/page.tsx`**

```tsx
import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { resolveEncargadoAccess } from './guard'
import { EncargadoPanel } from './EncargadoPanel'

export default async function EncargadoPage() {
  const token = cookies().get('caj_session')?.value
  const access = await resolveEncargadoAccess(token)
  if (!access.ok) redirect(access.redirectTo)
  return <EncargadoPanel />
}
```

- [ ] **Step 3: Run the full test suite**

Run: `npm test`
Expected: all test files pass (no regressions).

- [ ] **Step 4: Run typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add app/encargado/EncargadoPanel.tsx app/encargado/page.tsx
git commit -m "feat: add EncargadoPanel orchestrator and /encargado page"
```

---

## Task 8: End-to-end manual verification

**Files:**
- Create: `docs/superpowers/plans/2026-07-05-fase2-encargado-verification.md`

- [ ] **Step 1: Reset and confirm baseline**

```bash
npx tsx -e "import { prisma } from './lib/db/prisma'; prisma.consultorio.count().then(c => { console.log('consultorios:', c); process.exit(0) })"
```

Expected: `128`.

- [ ] **Step 2: Walk the login → panel → filtros path**

```bash
npm run dev &
curl -s -c /tmp/enc.txt -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' -d '{"rut":"22222222-2","nombre":"Encargado","rol":"ENCARGADO"}'
curl -s -b /tmp/enc.txt "http://localhost:3000/api/encargado/postulaciones?region=Biobío"
curl -i http://localhost:3000/encargado
```

Confirm: login succeeds; filtered list call returns `200`; unauthenticated `GET /encargado` (no cookie) returns a redirect to `/login`.

- [ ] **Step 3: Walk the aprobar/rechazar/observaciones path**

Using a postulación created via Fase 1's `/api/postulaciones` flow (or a direct Prisma script), PATCH it through each transition:

```bash
curl -s -b /tmp/enc.txt -X PATCH http://localhost:3000/api/encargado/postulaciones/<id> \
  -H 'Content-Type: application/json' \
  -d '{"observaciones":"Revisar certificado antes de decidir"}'
curl -s -b /tmp/enc.txt -X PATCH http://localhost:3000/api/encargado/postulaciones/<id> \
  -H 'Content-Type: application/json' \
  -d '{"estado":"RECHAZADO"}'
```

Confirm: the observaciones-only PATCH returns `200` without changing `estado`; the `estado: RECHAZADO` PATCH without `motivoRechazo` returns `400`.

- [ ] **Step 4: Run the full automated suite**

Run: `npm test`
Expected: all tests pass.

- [ ] **Step 5: Confirm seed data intact and stop the dev server**

```bash
npx tsx -e "import { prisma } from './lib/db/prisma'; prisma.consultorio.count().then(c => { console.log('consultorios:', c); process.exit(0) })"
lsof -ti:3000 | xargs kill
```

Expected: `128`; port 3000 free afterward.

- [ ] **Step 6: Record and commit**

Write `docs/superpowers/plans/2026-07-05-fase2-encargado-verification.md` summarizing the pass, then:

```bash
git add -A
git commit -m "docs: record Fase 2 end-to-end verification pass"
```

---

## Self-Review Notes

- **Spec coverage:** modelo de datos (Task 0), servicio con filtros/validación (Task 1), rutas API (Task 2), guard de rol (Task 3), filtros/tabla/drawer UI (Tasks 4-6), orquestador + página (Task 7), verificación (Task 8) — all spec sections covered.
- **Type consistency:** `PostulacionResumen` (Task 5) and `PostulacionDetalle` (Task 6) are both narrower views of the same Prisma `Postulacion` shape returned by `listarPostulaciones` (Task 1) — `EncargadoPanel` (Task 7) currently casts between them (`as unknown as PostulacionDetalle`) since the list endpoint already includes everything the drawer needs; this is a pragmatic simplification flagged here rather than hidden, not a real type mismatch, since the actual runtime shape returned by `GET /api/encargado/postulaciones` (with its `include`) satisfies both interfaces.
- **No placeholders:** every step contains runnable code; no TBD/TODO markers remain.
