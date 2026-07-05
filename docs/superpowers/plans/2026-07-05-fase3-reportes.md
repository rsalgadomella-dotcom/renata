# Fase 3 — Dashboard de reportes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the KPI/reporting dashboard for the CAJ Biobío práctica profesional platform — a protected `/reportes` page showing aggregate totals, approval rate, volume by region (all 6, always), and volume by month, backed by real Postgres data.

**Architecture:** Same Next.js App Router + Prisma/Postgres + service-layer pattern established in Fases 1-2. `/reportes` reuses Fase 2's `resolveEncargadoAccess` guard directly — no new guard file. New dependency: `recharts`.

**Tech Stack:** Next.js 14 (App Router), TypeScript, Tailwind CSS, Prisma, PostgreSQL, Recharts, Vitest + @testing-library/react.

## Global Constraints

- TypeScript strict mode.
- Palette: navy `#0B2545`, azul medio `#1E5C97`, dorado `#C9A227`, blanco `#FFFFFF`. Georgia serif / Arial sans.
- Las 6 regiones se listan siempre, explícitamente, en este orden: Biobío, Ñuble, La Araucanía, Los Ríos, Los Lagos, Aysén — el gráfico de volumen por región debe mostrar las 6 siempre, incluso con total 0.
- Ningún componente de UI importa `@prisma/client` directamente; solo `lib/services/*` lo hace.
- Nunca borrar los 128 registros reales de `Consultorio` en `beforeEach`/`afterEach` de ningún test.
- Nunca mezclar la cifra institucional "+2.000/año" del portal público con las métricas de este dashboard — todo sale del mismo dataset real.

---

## File Structure

```
lib/services/reportesService.ts
lib/services/reportesService.test.ts
app/api/reportes/route.ts
app/reportes/page.tsx
app/reportes/ReportesDashboard.tsx
app/reportes/ReportesDashboard.test.tsx
vitest.setup.ts                    → modified: add ResizeObserver polyfill (Recharts needs it in jsdom)
package.json                       → modified: add recharts dependency
```

---

## Task 0: `reportesService`

**Files:**
- Create: `lib/services/reportesService.ts`
- Test: `lib/services/reportesService.test.ts`

**Interfaces:**
- Consumes: `prisma` from `lib/db/prisma.ts`, `REGIONES` from `lib/regions.ts`.
- Produces:
  - `obtenerKPIs(): Promise<KPIs>` where `KPIs = { total: number; pendientes: number; aceptadas: number; rechazadas: number; enListaEspera: number; tasaAprobacion: number }`
  - `obtenerVolumenPorRegion(): Promise<{ region: string; total: number }[]>` — always 6 entries, in `REGIONES` order.
  - `obtenerVolumenPorMes(): Promise<{ mes: string; total: number }[]>` — grouped by `createdAt` month (`YYYY-MM`), sorted ascending.
  - Used by the API route (Task 1).

- [ ] **Step 1: Write the failing tests**

Create `lib/services/reportesService.test.ts`:

```ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { obtenerKPIs, obtenerVolumenPorRegion, obtenerVolumenPorMes } from './reportesService'

const consultorioIdsCreados: string[] = []

async function seedPostulacion(overrides: {
  region?: string
  estado?: 'PENDIENTE' | 'ACEPTADO' | 'RECHAZADO'
  enListaEspera?: boolean
} = {}) {
  const usuario = await prisma.usuario.create({
    data: { rut: `rut-${Date.now()}-${Math.random()}`, nombre: 'Test', rol: 'POSTULANTE' },
  })
  const postulante = await prisma.postulante.create({
    data: {
      usuarioId: usuario.id,
      apellido: 'Test',
      fechaNacimiento: new Date('2000-01-01'),
      domicilio: 'x',
      comuna: 'Concepción',
      telefono: '912345678',
      email: 'test@test.com',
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
  return prisma.postulacion.create({
    data: {
      folio: `CAJB-2026-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      postulanteId: postulante.id,
      cupoId: cupo.id,
      estado: overrides.estado ?? 'PENDIENTE',
      enListaEspera: overrides.enListaEspera ?? false,
    },
  })
}

describe('reportesService', () => {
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

  it('computes KPIs correctly across estados and lista de espera', async () => {
    await seedPostulacion({ estado: 'PENDIENTE' })
    await seedPostulacion({ estado: 'ACEPTADO' })
    await seedPostulacion({ estado: 'RECHAZADO' })
    await seedPostulacion({ estado: 'PENDIENTE', enListaEspera: true })
    const kpis = await obtenerKPIs()
    expect(kpis.total).toBe(4)
    expect(kpis.pendientes).toBe(2)
    expect(kpis.aceptadas).toBe(1)
    expect(kpis.rechazadas).toBe(1)
    expect(kpis.enListaEspera).toBe(1)
    expect(kpis.tasaAprobacion).toBe(50)
  })

  it('returns tasaAprobacion 0 when no decisions have been made yet', async () => {
    await seedPostulacion({ estado: 'PENDIENTE' })
    const kpis = await obtenerKPIs()
    expect(kpis.tasaAprobacion).toBe(0)
  })

  it('returns all 6 regions with correct counts, including zero-count regions', async () => {
    await seedPostulacion({ region: 'Biobío' })
    await seedPostulacion({ region: 'Biobío' })
    await seedPostulacion({ region: 'Aysén' })
    const volumen = await obtenerVolumenPorRegion()
    expect(volumen).toEqual([
      { region: 'Biobío', total: 2 },
      { region: 'Ñuble', total: 0 },
      { region: 'La Araucanía', total: 0 },
      { region: 'Los Ríos', total: 0 },
      { region: 'Los Lagos', total: 0 },
      { region: 'Aysén', total: 1 },
    ])
  })

  it('groups volumen por mes by createdAt month, sorted ascending', async () => {
    const p = await seedPostulacion({})
    const volumen = await obtenerVolumenPorMes()
    const mesEsperado = p.createdAt.toISOString().slice(0, 7)
    expect(volumen).toEqual([{ mes: mesEsperado, total: 1 }])
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- reportesService`
Expected: FAIL — `Cannot find module './reportesService'`

- [ ] **Step 3: Implement `lib/services/reportesService.ts`**

```ts
import { prisma } from '@/lib/db/prisma'
import { REGIONES } from '@/lib/regions'

export type KPIs = {
  total: number
  pendientes: number
  aceptadas: number
  rechazadas: number
  enListaEspera: number
  tasaAprobacion: number
}

export async function obtenerKPIs(): Promise<KPIs> {
  const [total, pendientes, aceptadas, rechazadas, enListaEspera] = await Promise.all([
    prisma.postulacion.count(),
    prisma.postulacion.count({ where: { estado: 'PENDIENTE' } }),
    prisma.postulacion.count({ where: { estado: 'ACEPTADO' } }),
    prisma.postulacion.count({ where: { estado: 'RECHAZADO' } }),
    prisma.postulacion.count({ where: { enListaEspera: true } }),
  ])
  const decididas = aceptadas + rechazadas
  const tasaAprobacion = decididas > 0 ? Math.round((aceptadas / decididas) * 100) : 0
  return { total, pendientes, aceptadas, rechazadas, enListaEspera, tasaAprobacion }
}

export async function obtenerVolumenPorRegion(): Promise<{ region: string; total: number }[]> {
  const postulaciones = await prisma.postulacion.findMany({
    select: { cupo: { select: { consultorio: { select: { region: true } } } } },
  })
  const counts = new Map<string, number>(REGIONES.map((r) => [r, 0]))
  for (const p of postulaciones) {
    const region = p.cupo.consultorio.region
    counts.set(region, (counts.get(region) ?? 0) + 1)
  }
  return REGIONES.map((region) => ({ region, total: counts.get(region) ?? 0 }))
}

export async function obtenerVolumenPorMes(): Promise<{ mes: string; total: number }[]> {
  const postulaciones = await prisma.postulacion.findMany({ select: { createdAt: true } })
  const counts = new Map<string, number>()
  for (const p of postulaciones) {
    const mes = p.createdAt.toISOString().slice(0, 7)
    counts.set(mes, (counts.get(mes) ?? 0) + 1)
  }
  return Array.from(counts.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([mes, total]) => ({ mes, total }))
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- reportesService`
Expected: PASS (all 4 tests)

- [ ] **Step 5: Commit**

```bash
git add lib/services/reportesService.ts lib/services/reportesService.test.ts
git commit -m "feat: add reportesService with KPIs and volume aggregations"
```

---

## Task 1: Reportes API route

**Files:**
- Create: `app/api/reportes/route.ts`

**Interfaces:**
- Consumes: `obtenerKPIs`, `obtenerVolumenPorRegion`, `obtenerVolumenPorMes` (Task 0), `readSessionToken` (Fase 1, `lib/session.ts`).
- Produces: `GET /api/reportes` returning `{ kpis, volumenPorRegion, volumenPorMes }` — used by `ReportesDashboard` (Task 2).

- [ ] **Step 1: Implement the route**

Create `app/api/reportes/route.ts`:

```ts
import { NextRequest, NextResponse } from 'next/server'
import { readSessionToken } from '@/lib/session'
import { obtenerKPIs, obtenerVolumenPorRegion, obtenerVolumenPorMes } from '@/lib/services/reportesService'

export async function GET(req: NextRequest) {
  const token = req.cookies.get('caj_session')?.value
  const session = token ? readSessionToken(token) : null
  if (!session || session.rol !== 'ENCARGADO') {
    return NextResponse.json({ error: 'no autorizado' }, { status: 401 })
  }

  const [kpis, volumenPorRegion, volumenPorMes] = await Promise.all([
    obtenerKPIs(),
    obtenerVolumenPorRegion(),
    obtenerVolumenPorMes(),
  ])
  return NextResponse.json({ kpis, volumenPorRegion, volumenPorMes })
}
```

- [ ] **Step 2: Verify manually with curl**

```bash
npm run dev &
curl -s -c /tmp/rep.txt -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' -d '{"rut":"22222222-2","nombre":"Encargado","rol":"ENCARGADO"}'
curl -s -b /tmp/rep.txt http://localhost:3000/api/reportes
curl -i http://localhost:3000/api/reportes
```

Expected: authenticated call returns `200` with `{"kpis": {...}, "volumenPorRegion": [...6 entries...], "volumenPorMes": [...]}`; unauthenticated call returns `401`. Stop the dev server afterward (`lsof -ti:3000 | xargs kill`).

- [ ] **Step 3: Commit**

```bash
git add app/api/reportes
git commit -m "feat: add reportes API route"
```

---

## Task 2: `ReportesDashboard` + page wiring

**Files:**
- Modify: `package.json` (add `recharts` dependency)
- Modify: `vitest.setup.ts` (add `ResizeObserver` polyfill — Recharts requires it and jsdom doesn't provide one)
- Create: `app/reportes/ReportesDashboard.tsx`
- Test: `app/reportes/ReportesDashboard.test.tsx`
- Create: `app/reportes/page.tsx`

**Interfaces:**
- Consumes: `GET /api/reportes` (Task 1), `resolveEncargadoAccess` (Fase 2, `app/encargado/guard.ts` — imported directly, no new guard file created).
- Produces: the full `/reportes` page.

- [ ] **Step 1: Install recharts**

```bash
npm install recharts
```

- [ ] **Step 2: Add the ResizeObserver polyfill to `vitest.setup.ts`**

Add this to the existing `vitest.setup.ts` (append, don't replace what's already there):

```ts
class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
// @ts-expect-error jsdom has no ResizeObserver; Recharts' ResponsiveContainer needs one to measure and render.
global.ResizeObserver = global.ResizeObserver || ResizeObserverMock
```

- [ ] **Step 3: Write the failing test**

Create `app/reportes/ReportesDashboard.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { ReportesDashboard } from './ReportesDashboard'

const mockData = {
  kpis: { total: 4, pendientes: 2, aceptadas: 1, rechazadas: 1, enListaEspera: 1, tasaAprobacion: 50 },
  volumenPorRegion: [
    { region: 'Biobío', total: 2 },
    { region: 'Ñuble', total: 0 },
    { region: 'La Araucanía', total: 0 },
    { region: 'Los Ríos', total: 0 },
    { region: 'Los Lagos', total: 0 },
    { region: 'Aysén', total: 1 },
  ],
  volumenPorMes: [{ mes: '2026-07', total: 4 }],
}

describe('ReportesDashboard', () => {
  beforeEach(() => {
    global.fetch = vi.fn(async () => ({ ok: true, json: async () => mockData })) as unknown as typeof fetch
  })

  it('renders KPI totals after fetching', async () => {
    render(<ReportesDashboard />)
    await waitFor(() => {
      expect(screen.getByText('4')).toBeInTheDocument()
    })
    expect(screen.getByText('50%')).toBeInTheDocument()
  })

  it('renders all 6 region labels in the volumen chart', async () => {
    render(<ReportesDashboard />)
    await waitFor(() => {
      expect(screen.getByText('Biobío')).toBeInTheDocument()
    })
    ;['Ñuble', 'La Araucanía', 'Los Ríos', 'Los Lagos', 'Aysén'].forEach((r) => {
      expect(screen.getByText(r)).toBeInTheDocument()
    })
  })
})
```

- [ ] **Step 4: Run test to verify it fails**

Run: `npm test -- ReportesDashboard`
Expected: FAIL — module not found

- [ ] **Step 5: Implement `app/reportes/ReportesDashboard.tsx`**

```tsx
'use client'

import { useState, useEffect } from 'react'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'

type KPIs = {
  total: number
  pendientes: number
  aceptadas: number
  rechazadas: number
  enListaEspera: number
  tasaAprobacion: number
}

type VolumenRegion = { region: string; total: number }
type VolumenMes = { mes: string; total: number }

export function ReportesDashboard() {
  const [kpis, setKpis] = useState<KPIs | null>(null)
  const [volumenPorRegion, setVolumenPorRegion] = useState<VolumenRegion[]>([])
  const [volumenPorMes, setVolumenPorMes] = useState<VolumenMes[]>([])

  useEffect(() => {
    fetch('/api/reportes')
      .then((r) => r.json())
      .then((data) => {
        setKpis(data.kpis)
        setVolumenPorRegion(data.volumenPorRegion ?? [])
        setVolumenPorMes(data.volumenPorMes ?? [])
      })
  }, [])

  if (!kpis) {
    return (
      <main className="min-h-screen bg-white p-6">
        <p className="font-sans">Cargando...</p>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-white p-6">
      <h1 className="font-serif text-2xl text-caj-navy mb-6">Dashboard de reportes</h1>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-8">
        <div className="border rounded p-4">
          <p className="font-sans text-sm text-gray-600">Total postulaciones</p>
          <p className="font-serif text-3xl text-caj-navy">{kpis.total}</p>
        </div>
        <div className="border rounded p-4">
          <p className="font-sans text-sm text-gray-600">Pendientes</p>
          <p className="font-serif text-3xl text-caj-navy">{kpis.pendientes}</p>
        </div>
        <div className="border rounded p-4">
          <p className="font-sans text-sm text-gray-600">Aceptadas</p>
          <p className="font-serif text-3xl text-caj-navy">{kpis.aceptadas}</p>
        </div>
        <div className="border rounded p-4">
          <p className="font-sans text-sm text-gray-600">Rechazadas</p>
          <p className="font-serif text-3xl text-caj-navy">{kpis.rechazadas}</p>
        </div>
        <div className="border rounded p-4">
          <p className="font-sans text-sm text-gray-600">En lista de espera</p>
          <p className="font-serif text-3xl text-caj-navy">{kpis.enListaEspera}</p>
        </div>
        <div className="border rounded p-4">
          <p className="font-sans text-sm text-gray-600">Tasa de aprobación</p>
          <p className="font-serif text-3xl text-caj-gold">{kpis.tasaAprobacion}%</p>
        </div>
      </div>

      <h2 className="font-serif text-xl text-caj-navy mb-2">Volumen por región</h2>
      <div className="mb-8" style={{ width: '100%', height: 300 }}>
        <ResponsiveContainer>
          <BarChart data={volumenPorRegion}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="region" />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Bar dataKey="total" fill="#1E5C97" />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <h2 className="font-serif text-xl text-caj-navy mb-2">Volumen por mes</h2>
      <div style={{ width: '100%', height: 300 }}>
        <ResponsiveContainer>
          <BarChart data={volumenPorMes}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="mes" />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Bar dataKey="total" fill="#C9A227" />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </main>
  )
}
```

- [ ] **Step 6: Run test to verify it passes**

Run: `npm test -- ReportesDashboard`
Expected: PASS (2 tests). If Recharts still doesn't render its children in jsdom despite the `ResizeObserver` polyfill (its `ResponsiveContainer` may need a nonzero measured size before rendering), check whether the container needs an explicit width/height mock too — jsdom elements report `0` for `offsetWidth`/`offsetHeight` by default. If the region-label test still fails after the polyfill, add this to the same test file (not `vitest.setup.ts`, to keep it scoped to tests that need it):

```ts
beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, value: 800 })
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, value: 300 })
})
```

- [ ] **Step 7: Implement `app/reportes/page.tsx`**

```tsx
import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { resolveEncargadoAccess } from '@/app/encargado/guard'
import { ReportesDashboard } from './ReportesDashboard'

export default async function ReportesPage() {
  const token = cookies().get('caj_session')?.value
  const access = await resolveEncargadoAccess(token)
  if (!access.ok) redirect(access.redirectTo)
  return <ReportesDashboard />
}
```

- [ ] **Step 8: Run the full test suite**

Run: `npm test`
Expected: all test files pass (no regressions).

- [ ] **Step 9: Run typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 10: Commit**

```bash
git add package.json package-lock.json vitest.setup.ts app/reportes
git commit -m "feat: add ReportesDashboard with Recharts and /reportes page"
```

---

## Task 3: End-to-end manual verification

**Files:**
- Create: `docs/superpowers/plans/2026-07-05-fase3-reportes-verification.md`

- [ ] **Step 1: Confirm baseline**

```bash
npx tsx -e "import { prisma } from './lib/db/prisma'; prisma.consultorio.count().then(c => { console.log('consultorios:', c); process.exit(0) })"
```

Expected: `128`.

- [ ] **Step 2: Walk the login → dashboard path**

```bash
npm run dev &
curl -s -c /tmp/rep.txt -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' -d '{"rut":"22222222-2","nombre":"Encargado","rol":"ENCARGADO"}'
curl -s -b /tmp/rep.txt http://localhost:3000/api/reportes
curl -i http://localhost:3000/reportes
```

Confirm: login succeeds; `/api/reportes` returns `200` with `kpis`, `volumenPorRegion` (6 entries), `volumenPorMes`; unauthenticated `GET /reportes` redirects to `/login`.

- [ ] **Step 3: Confirm real data reflects actual DB state**

Using a script, create 2-3 real postulaciones across different regiones/estados (matching the real Fase 1/2 flow or direct Prisma), then re-fetch `/api/reportes` and confirm the returned numbers match what was created. Clean up test data afterward (never touch `consultorio`).

- [ ] **Step 4: Run the full automated test suite**

Run: `npm test`
Expected: all tests pass.

- [ ] **Step 5: Confirm seed data intact and stop the dev server**

```bash
npx tsx -e "import { prisma } from './lib/db/prisma'; prisma.consultorio.count().then(c => { console.log('consultorios:', c); process.exit(0) })"
lsof -ti:3000 | xargs kill
```

Expected: `128`; port 3000 free afterward.

- [ ] **Step 6: Record and commit**

Write `docs/superpowers/plans/2026-07-05-fase3-reportes-verification.md` summarizing the pass, then:

```bash
git add -A
git commit -m "docs: record Fase 3 end-to-end verification pass"
```

---

## Self-Review Notes

- **Spec coverage:** KPIs (Task 0), volumen por región con las 6 siempre (Task 0), volumen por mes (Task 0), endpoint único (Task 1), dashboard con Recharts reutilizando el guard de Fase 2 (Task 2), verificación (Task 3) — all spec sections covered.
- **Type consistency:** `KPIs`, `{ region, total }[]`, `{ mes, total }[]` shapes are defined once in `reportesService.ts` (Task 0) and consumed identically by the route (Task 1) and the dashboard component (Task 2) — no divergent type names.
- **No placeholders:** every step contains runnable code or exact commands; the Recharts/jsdom rendering risk in Task 2 Step 6 is handled with a concrete fallback fix, not a "handle if needed" placeholder.
