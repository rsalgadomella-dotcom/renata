# Fase 1 — Portal público, login simulado, postulación y seguimiento — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the postulante-facing half of the CAJ Biobío práctica profesional platform: a public portal, simulated ClaveÚnica login, a 4-step application form with real consultorio/cupo selection, and folio-based status tracking — backed by a real (if simulated-content) Postgres database, not in-memory mocks.

**Architecture:** Next.js App Router project with TypeScript, Tailwind CSS, and Prisma over Postgres. UI components never touch Prisma directly — they call functions in `lib/services/*`, which are the only layer that talks to the database. This boundary is what lets CAJ's real backend/ClaveÚnica replace the simulated pieces later without touching any screen.

**Tech Stack:** Next.js 14 (App Router), TypeScript, Tailwind CSS, Prisma, PostgreSQL (Docker locally / Neon on Vercel), Vitest + @testing-library/react for tests.

## Global Constraints

- Node.js 20+, Next.js App Router, TypeScript strict mode.
- Palette: navy `#0B2545`, azul medio `#1E5C97`, dorado `#C9A227`, blanco `#FFFFFF`.
- Tipografía: Georgia (serif) para títulos/institucional, Arial (sans-serif) para UI/texto funcional.
- Las 6 regiones se listan siempre, explícitamente, en este orden: Biobío, Ñuble, La Araucanía, Los Ríos, Los Lagos, Aysén.
- La verificación de documentos se describe siempre como **"verificación asistida de formato, con validación final humana"** — nunca como 100% automática o legalmente definitiva.
- Todo dato mostrado en cualquier panel debe salir del mismo dataset/seed — no mezclar fuentes.
- Ningún componente de UI importa `@prisma/client` directamente; solo `lib/services/*` lo hace.

---

## File Structure

```
docker-compose.yml              → Postgres local para dev/tests
.env                            → DATABASE_URL, SESSION_SECRET
prisma/
  schema.prisma
  seed.ts                       → siembra 128 consultorios + usuarios de prueba
  data/consultorios.json        → 128 unidades reales de CAJ Biobío (YA EXISTE, no regenerar)
lib/
  db/prisma.ts                  → cliente Prisma singleton
  session.ts                    → firma/verifica cookie de sesión (HMAC)
  regions.ts                    → REGIONES const (las 6, en orden)
  verificacionDocumento.ts      → verificación asistida de formato
  services/
    authService.ts
    applicationService.ts
    consultorioService.ts
app/
  layout.tsx
  page.tsx                      → portal público
  login/page.tsx
  postulacion/page.tsx          → wizard orquestador (client component)
  seguimiento/[folio]/page.tsx
  api/
    auth/login/route.ts
    auth/session/route.ts
    auth/logout/route.ts
    consultorios/route.ts
    postulaciones/route.ts
    postulaciones/[folio]/route.ts
components/
  portal/Header.tsx
  portal/Hero.tsx
  portal/GuiaPractica.tsx
  portal/ComoFunciona.tsx
  portal/Footer.tsx
  postulacion/StepDatosPersonales.tsx
  postulacion/StepAcademico.tsx
  postulacion/StepDocumentos.tsx
  postulacion/StepConsultorio.tsx
  seguimiento/Timeline.tsx
vitest.config.ts
vitest.setup.ts
```

Files that change together (e.g., a service and its route handler) stay grouped by task below, but live in their natural directory (`lib/services` vs `app/api`) — Next.js requires the route location, so we don't collapse that split.

---

## Task 0: Project scaffold

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.js`, `tailwind.config.ts`, `postcss.config.js`, `.eslintrc.json`, `.gitignore`
- Create: `app/layout.tsx`, `app/page.tsx` (placeholder), `app/globals.css`
- Create: `vitest.config.ts`, `vitest.setup.ts`

**Interfaces:**
- Produces: a runnable `npm run dev` (Next.js) and `npm test` (Vitest) with Tailwind's navy/gold theme available as `bg-caj-navy`, `text-caj-gold`, etc.

- [ ] **Step 1: Scaffold Next.js app**

```bash
npx create-next-app@14 . --typescript --tailwind --eslint --app --no-src-dir --import-alias "@/*"
```

When prompted to use an existing directory, confirm yes.

- [ ] **Step 2: Extend Tailwind theme with the institutional palette**

Edit `tailwind.config.ts`:

```ts
import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        'caj-navy': '#0B2545',
        'caj-blue': '#1E5C97',
        'caj-gold': '#C9A227',
      },
      fontFamily: {
        serif: ['Georgia', 'serif'],
        sans: ['Arial', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
export default config
```

- [ ] **Step 3: Install test tooling**

```bash
npm install -D vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/jest-dom
```

Create `vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    globals: true,
  },
  resolve: {
    alias: { '@': path.resolve(__dirname, '.') },
  },
})
```

Create `vitest.setup.ts`:

```ts
import '@testing-library/jest-dom/vitest'
```

Add to `package.json` scripts:

```json
{
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest"
  }
}
```

- [ ] **Step 4: Verify dev server and test runner both boot**

Run: `npm test`
Expected: "No test files found" (exit code 0 or 1 depending on Vitest version — acceptable, confirms Vitest runs). Then run `npm run dev`, load `http://localhost:3000`, confirm the default Next.js page renders.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "chore: scaffold Next.js app with Tailwind institutional theme and Vitest"
```

---

## Task 1: Postgres (Docker) + Prisma schema + migration

**Files:**
- Create: `docker-compose.yml`
- Create: `.env`, `.env.example`
- Create: `prisma/schema.prisma`
- Create: `lib/db/prisma.ts`

**Interfaces:**
- Produces: `prisma` singleton exported from `lib/db/prisma.ts` as `export const prisma: PrismaClient`, used by every service in later tasks.

- [ ] **Step 1: Add docker-compose for local Postgres**

Create `docker-compose.yml`:

```yaml
services:
  db:
    image: postgres:16
    restart: unless-stopped
    environment:
      POSTGRES_USER: caj
      POSTGRES_PASSWORD: caj
      POSTGRES_DB: caj_biobio
    ports:
      - '5432:5432'
    volumes:
      - caj_pg_data:/var/lib/postgresql/data
volumes:
  caj_pg_data:
```

- [ ] **Step 2: Start Postgres and set env vars**

```bash
docker compose up -d db
```

Create `.env.example` (commit this) and `.env` (gitignored):

```
DATABASE_URL="postgresql://caj:caj@localhost:5432/caj_biobio?schema=public"
SESSION_SECRET="dev-secret-change-in-production"
```

Confirm `.env` is in `.gitignore` (create_next_app already adds it — verify).

- [ ] **Step 3: Install Prisma and write the schema**

```bash
npm install prisma @prisma/client
npx prisma init --datasource-provider postgresql
```

Replace the generated `prisma/schema.prisma` with:

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model Usuario {
  id         String      @id @default(cuid())
  rut        String      @unique
  nombre     String
  rol        Rol
  postulante Postulante?
  createdAt  DateTime    @default(now())
}

enum Rol {
  POSTULANTE
  ENCARGADO
}

model Postulante {
  id                 String        @id @default(cuid())
  usuario            Usuario       @relation(fields: [usuarioId], references: [id])
  usuarioId          String        @unique
  apellido           String
  fechaNacimiento    DateTime
  domicilio          String
  comuna             String
  telefono           String
  email              String
  universidad        String
  sede               String
  situacionAcademica String
  anioEgreso         Int?
  postulaciones      Postulacion[]
}

model Consultorio {
  id        String            @id @default(cuid())
  nombre    String
  region    String
  comuna    String
  direccion String
  horario   String
  contacto  String
  cupos     CupoConsultorio[]
}

model CupoConsultorio {
  id            String        @id @default(cuid())
  consultorio   Consultorio   @relation(fields: [consultorioId], references: [id])
  consultorioId String
  fecha         DateTime
  cuposTotales  Int
  cuposOcupados Int           @default(0)
  postulaciones Postulacion[]

  @@unique([consultorioId, fecha])
}

model Postulacion {
  id            String            @id @default(cuid())
  folio         String            @unique
  postulante    Postulante        @relation(fields: [postulanteId], references: [id])
  postulanteId  String
  cupo          CupoConsultorio   @relation(fields: [cupoId], references: [id])
  cupoId        String
  estado        EstadoPostulacion @default(PENDIENTE)
  enListaEspera Boolean           @default(false)
  posicionEspera Int?
  motivoRechazo String?
  documentos    Documento[]
  createdAt     DateTime          @default(now())
  decididoAt    DateTime?
  inicioFecha   DateTime?
  inicioHora    String?
  inicioLugar   String?
}

enum EstadoPostulacion {
  PENDIENTE
  ACEPTADO
  RECHAZADO
}

model Documento {
  id            String      @id @default(cuid())
  postulacion   Postulacion @relation(fields: [postulacionId], references: [id])
  postulacionId String
  tipo          String
  urlArchivo    String
  verificado    Boolean
  mensaje       String
}
```

- [ ] **Step 4: Run the first migration**

```bash
npx prisma migrate dev --name init
```

Expected: migration succeeds, `prisma/migrations/<timestamp>_init/migration.sql` is created, Prisma Client is generated with no errors.

- [ ] **Step 5: Create the Prisma singleton**

Create `lib/db/prisma.ts`:

```ts
import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient }

export const prisma = globalForPrisma.prisma ?? new PrismaClient()

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma
}
```

- [ ] **Step 6: Verify with a throwaway script**

```bash
npx tsx -e "import { prisma } from './lib/db/prisma'; prisma.usuario.count().then(c => { console.log('usuarios:', c); process.exit(0) })"
```

Expected: prints `usuarios: 0` (empty table, no errors). If `tsx` is missing, `npm install -D tsx` first.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: add Postgres via Docker, Prisma schema, and DB client"
```

---

## Task 2: Consultorios seed (real data) + region constants

**Files:**
- Reuse: `prisma/data/consultorios.json` (already exists in the repo — 128 real CAJ Biobío units, do not regenerate)
- Create: `lib/regions.ts`
- Create: `prisma/seed.ts`
- Test: `lib/regions.test.ts`

**Interfaces:**
- Produces: `REGIONES: readonly string[]` (exactly 6, in fixed order) from `lib/regions.ts`, used by `consultorioService` and the portal/form UI in later tasks.
- Produces: a working `npx prisma db seed` that inserts exactly 128 `Consultorio` rows.

- [ ] **Step 1: Write the failing test for region constants**

Create `lib/regions.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { REGIONES } from './regions'

describe('REGIONES', () => {
  it('lists exactly the 6 CAJ Biobío regions in the required order', () => {
    expect(REGIONES).toEqual([
      'Biobío',
      'Ñuble',
      'La Araucanía',
      'Los Ríos',
      'Los Lagos',
      'Aysén',
    ])
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- regions`
Expected: FAIL — `Cannot find module './regions'`

- [ ] **Step 3: Implement `lib/regions.ts`**

```ts
export const REGIONES = [
  'Biobío',
  'Ñuble',
  'La Araucanía',
  'Los Ríos',
  'Los Lagos',
  'Aysén',
] as const

export type Region = (typeof REGIONES)[number]
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- regions`
Expected: PASS

- [ ] **Step 5: Write the seed script**

Create `prisma/seed.ts`:

```ts
import { PrismaClient } from '@prisma/client'
import consultorios from './data/consultorios.json'

const prisma = new PrismaClient()

async function main() {
  await prisma.postulacion.deleteMany()
  await prisma.cupoConsultorio.deleteMany()
  await prisma.consultorio.deleteMany()
  await prisma.postulante.deleteMany()
  await prisma.usuario.deleteMany()

  for (const c of consultorios as Array<{
    nombre: string
    region: string
    comuna: string
    direccion: string
    horario: string
    contacto: string
  }>) {
    await prisma.consultorio.create({ data: c })
  }

  await prisma.usuario.create({
    data: { rut: '11111111-1', nombre: 'Postulante de Prueba', rol: 'POSTULANTE' },
  })
  await prisma.usuario.create({
    data: { rut: '22222222-2', nombre: 'Encargado de Prueba', rol: 'ENCARGADO' },
  })

  console.log(`Sembrados ${consultorios.length} consultorios.`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
```

Add to `package.json`:

```json
{
  "prisma": {
    "seed": "tsx prisma/seed.ts"
  }
}
```

- [ ] **Step 6: Run the seed and verify counts by region**

```bash
npx prisma db seed
npx tsx -e "
import { prisma } from './lib/db/prisma'
prisma.consultorio.groupBy({ by: ['region'], _count: true }).then((rows) => {
  console.log(rows)
  process.exit(0)
})
"
```

Expected output (order may vary): `Biobío: 36, Ñuble: 21, La Araucanía: 33, Los Ríos: 12, Los Lagos: 21, Aysén: 5` — 128 total.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: seed real CAJ Biobío consultorios and region constants"
```

---

## Task 3: Session cookie utility

**Files:**
- Create: `lib/session.ts`
- Test: `lib/session.test.ts`

**Interfaces:**
- Produces: `createSessionToken(payload: SessionPayload): string` and `readSessionToken(token: string): SessionPayload | null`, used by `authService` (Task 4) and route handlers (Task 5).
- `SessionPayload = { usuarioId: string; rol: 'POSTULANTE' | 'ENCARGADO' }`

- [ ] **Step 1: Write the failing test**

Create `lib/session.test.ts`:

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- session`
Expected: FAIL — `Cannot find module './session'`

- [ ] **Step 3: Implement `lib/session.ts`**

```ts
import { createHmac, timingSafeEqual } from 'crypto'

export type SessionPayload = {
  usuarioId: string
  rol: 'POSTULANTE' | 'ENCARGADO'
}

function secret(): string {
  const s = process.env.SESSION_SECRET
  if (!s) throw new Error('SESSION_SECRET no está configurado')
  return s
}

function sign(data: string): string {
  return createHmac('sha256', secret()).update(data).digest('base64url')
}

export function createSessionToken(payload: SessionPayload): string {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const signature = sign(data)
  return `${data}.${signature}`
}

export function readSessionToken(token: string): SessionPayload | null {
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [data, signature] = parts
  const expected = sign(data)
  const a = Buffer.from(signature)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  try {
    return JSON.parse(Buffer.from(data, 'base64url').toString('utf8'))
  } catch {
    return null
  }
}
```

Add `SESSION_SECRET` check: ensure `.env` (Task 1) already defines it for local dev.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- session`
Expected: PASS (all 3 tests)

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add HMAC-signed session token utility"
```

---

## Task 4: authService

**Files:**
- Create: `lib/services/authService.ts`
- Test: `lib/services/authService.test.ts`

**Interfaces:**
- Consumes: `prisma` from `lib/db/prisma.ts` (Task 1).
- Produces: `loginSimulado(input: { rut: string; nombre: string; rol: 'POSTULANTE' | 'ENCARGADO' }): Promise<Usuario>`, used by the `/api/auth/login` route (Task 5).
- Produces: `obtenerUsuario(usuarioId: string): Promise<Usuario | null>`, used by `/api/auth/session` (Task 5).

- [ ] **Step 1: Write the failing test**

Create `lib/services/authService.test.ts`:

```ts
import { describe, it, expect, beforeEach } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { loginSimulado, obtenerUsuario } from './authService'

describe('authService', () => {
  beforeEach(async () => {
    await prisma.usuario.deleteMany()
  })

  it('creates a new Usuario on first login by rut', async () => {
    const usuario = await loginSimulado({
      rut: '10.000.000-1',
      nombre: 'Ana Soto',
      rol: 'POSTULANTE',
    })
    expect(usuario.rut).toBe('10.000.000-1')
    expect(usuario.rol).toBe('POSTULANTE')
  })

  it('reuses the existing Usuario on a second login with the same rut', async () => {
    const first = await loginSimulado({ rut: '10.000.000-1', nombre: 'Ana Soto', rol: 'POSTULANTE' })
    const second = await loginSimulado({ rut: '10.000.000-1', nombre: 'Ana Soto', rol: 'POSTULANTE' })
    expect(second.id).toBe(first.id)
    const count = await prisma.usuario.count()
    expect(count).toBe(1)
  })

  it('returns null for an unknown usuarioId', async () => {
    const usuario = await obtenerUsuario('does-not-exist')
    expect(usuario).toBeNull()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- authService`
Expected: FAIL — `Cannot find module './authService'`

- [ ] **Step 3: Implement `lib/services/authService.ts`**

```ts
import { prisma } from '@/lib/db/prisma'
import type { Rol, Usuario } from '@prisma/client'

export async function loginSimulado(input: {
  rut: string
  nombre: string
  rol: Rol
}): Promise<Usuario> {
  return prisma.usuario.upsert({
    where: { rut: input.rut },
    update: {},
    create: { rut: input.rut, nombre: input.nombre, rol: input.rol },
  })
}

export async function obtenerUsuario(usuarioId: string): Promise<Usuario | null> {
  return prisma.usuario.findUnique({ where: { id: usuarioId } })
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- authService`
Expected: PASS (all 3 tests). Requires `docker compose up -d db` running and migrations applied (Task 1).

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add authService with simulated ClaveÚnica login"
```

---

## Task 5: Auth API routes

**Files:**
- Create: `app/api/auth/login/route.ts`
- Create: `app/api/auth/session/route.ts`
- Create: `app/api/auth/logout/route.ts`

**Interfaces:**
- Consumes: `loginSimulado`, `obtenerUsuario` (Task 4), `createSessionToken`, `readSessionToken` (Task 3).
- Produces: `POST /api/auth/login`, `GET /api/auth/session`, `POST /api/auth/logout`, used by the login page (Task 6) and later guards (Task 16).

- [ ] **Step 1: Implement the login route**

Create `app/api/auth/login/route.ts`:

```ts
import { NextRequest, NextResponse } from 'next/server'
import { loginSimulado } from '@/lib/services/authService'
import { createSessionToken } from '@/lib/session'

export async function POST(req: NextRequest) {
  const body = await req.json()
  const { rut, nombre, rol } = body as { rut?: string; nombre?: string; rol?: string }

  if (!rut || !nombre || (rol !== 'POSTULANTE' && rol !== 'ENCARGADO')) {
    return NextResponse.json({ error: 'rut, nombre y rol son requeridos' }, { status: 400 })
  }

  const usuario = await loginSimulado({ rut, nombre, rol })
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

- [ ] **Step 2: Implement the session route**

Create `app/api/auth/session/route.ts`:

```ts
import { NextRequest, NextResponse } from 'next/server'
import { readSessionToken } from '@/lib/session'
import { obtenerUsuario } from '@/lib/services/authService'

export async function GET(req: NextRequest) {
  const token = req.cookies.get('caj_session')?.value
  if (!token) return NextResponse.json({ usuario: null }, { status: 401 })

  const payload = readSessionToken(token)
  if (!payload) return NextResponse.json({ usuario: null }, { status: 401 })

  const usuario = await obtenerUsuario(payload.usuarioId)
  if (!usuario) return NextResponse.json({ usuario: null }, { status: 401 })

  return NextResponse.json({ usuario })
}
```

- [ ] **Step 3: Implement the logout route**

Create `app/api/auth/logout/route.ts`:

```ts
import { NextResponse } from 'next/server'

export async function POST() {
  const res = NextResponse.json({ ok: true })
  res.cookies.set('caj_session', '', { path: '/', maxAge: 0 })
  return res
}
```

- [ ] **Step 4: Verify manually with curl**

```bash
npm run dev &
curl -i -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"rut":"10.000.000-1","nombre":"Ana Soto","rol":"POSTULANTE"}' \
  -c /tmp/caj_cookies.txt
curl -i http://localhost:3000/api/auth/session -b /tmp/caj_cookies.txt
```

Expected: login response `200` with `usuario` JSON and a `Set-Cookie: caj_session=...` header; session response `200` with the same `usuario`.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add auth API routes (login, session, logout)"
```

---

## Task 6: Login page UI

**Files:**
- Create: `app/login/page.tsx`
- Test: `app/login/page.test.tsx`

**Interfaces:**
- Consumes: `POST /api/auth/login` (Task 5).
- Produces: a page at `/login` that redirects to `/postulacion` (rol `POSTULANTE`) after successful login, used as the destination of the portal's final CTA (Task 15).

- [ ] **Step 1: Write the failing render test**

Create `app/login/page.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import LoginPage from './page'

describe('LoginPage', () => {
  it('renders RUT input, name input, and role selector', () => {
    render(<LoginPage />)
    expect(screen.getByLabelText(/rut/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/nombre/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /postulante/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /encargado/i })).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- login/page`
Expected: FAIL — `Cannot find module './page'`

- [ ] **Step 3: Implement `app/login/page.tsx`**

```tsx
'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function LoginPage() {
  const router = useRouter()
  const [rut, setRut] = useState('')
  const [nombre, setNombre] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function ingresar(rol: 'POSTULANTE' | 'ENCARGADO') {
    setError(null)
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rut, nombre, rol }),
    })
    if (!res.ok) {
      setError('No se pudo ingresar. Verifica tu RUT y nombre.')
      return
    }
    router.push(rol === 'POSTULANTE' ? '/postulacion' : '/encargado')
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
          className="w-full border rounded px-3 py-2 mb-6"
          placeholder="Ana Soto"
        />

        {error && <p className="text-red-600 text-sm mb-4">{error}</p>}

        <div className="flex gap-3">
          <button
            onClick={() => ingresar('POSTULANTE')}
            className="flex-1 bg-caj-blue text-white rounded py-2 font-sans"
          >
            Postulante
          </button>
          <button
            onClick={() => ingresar('ENCARGADO')}
            className="flex-1 bg-caj-gold text-caj-navy rounded py-2 font-sans"
          >
            Encargado
          </button>
        </div>
      </div>
    </main>
  )
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- login/page`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add simulated ClaveÚnica login page"
```

---

## Task 7: applicationService (folio, crear postulación, doble-postulación)

**Files:**
- Create: `lib/services/applicationService.ts`
- Test: `lib/services/applicationService.test.ts`

**Interfaces:**
- Consumes: `prisma` (Task 1).
- Produces:
  - `generarFolio(): string`
  - `crearPostulacion(input: CrearPostulacionInput): Promise<Postulacion>` — throws `DoublePostulationError` if the postulante already has a `PENDIENTE` or `ACEPTADO` postulación.
  - `obtenerPorFolio(folio: string): Promise<Postulacion | null>` (includes `documentos` and `cupo.consultorio`)
  - Used by API routes in Task 9.

- [ ] **Step 1: Write the failing tests**

Create `lib/services/applicationService.test.ts`:

```ts
import { describe, it, expect, beforeEach } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import {
  generarFolio,
  crearPostulacion,
  obtenerPorFolio,
  DoublePostulationError,
} from './applicationService'

async function seedPostulanteConCupo() {
  const usuario = await prisma.usuario.create({
    data: { rut: `rut-${Date.now()}-${Math.random()}`, nombre: 'Test', rol: 'POSTULANTE' },
  })
  const postulante = await prisma.postulante.create({
    data: {
      usuarioId: usuario.id,
      apellido: 'Soto',
      fechaNacimiento: new Date('2000-01-01'),
      domicilio: 'Calle Falsa 123',
      comuna: 'Concepción',
      telefono: '912345678',
      email: 'ana@example.com',
      universidad: 'UDD',
      sede: 'Concepción',
      situacionAcademica: 'EGRESADO',
      anioEgreso: 2025,
    },
  })
  const consultorio = await prisma.consultorio.create({
    data: {
      nombre: 'CAJ Test',
      region: 'Biobío',
      comuna: 'Concepción',
      direccion: 'Freire 123',
      horario: 'Lunes a viernes',
      contacto: 'test@cajbiobio.cl',
    },
  })
  const cupo = await prisma.cupoConsultorio.create({
    data: { consultorioId: consultorio.id, fecha: new Date('2026-08-01'), cuposTotales: 1 },
  })
  return { postulante, cupo }
}

describe('applicationService', () => {
  beforeEach(async () => {
    await prisma.postulacion.deleteMany()
    await prisma.cupoConsultorio.deleteMany()
    await prisma.consultorio.deleteMany()
    await prisma.postulante.deleteMany()
    await prisma.usuario.deleteMany()
  })

  it('generates a folio matching CAJB-YYYY-XXXXXX', () => {
    const folio = generarFolio()
    expect(folio).toMatch(/^CAJB-\d{4}-[A-Z0-9]{6}$/)
  })

  it('creates a postulación with folio and PENDIENTE state', async () => {
    const { postulante, cupo } = await seedPostulanteConCupo()
    const postulacion = await crearPostulacion({
      postulanteId: postulante.id,
      cupoId: cupo.id,
      documentos: [{ tipo: 'SOLICITUD_PRACTICA', urlArchivo: 'x.pdf', verificado: true, mensaje: 'ok' }],
    })
    expect(postulacion.estado).toBe('PENDIENTE')
    expect(postulacion.folio).toMatch(/^CAJB-/)

    const found = await obtenerPorFolio(postulacion.folio)
    expect(found?.id).toBe(postulacion.id)
  })

  it('rejects a second postulación while one is PENDIENTE', async () => {
    const { postulante, cupo } = await seedPostulanteConCupo()
    await crearPostulacion({
      postulanteId: postulante.id,
      cupoId: cupo.id,
      documentos: [{ tipo: 'SOLICITUD_PRACTICA', urlArchivo: 'x.pdf', verificado: true, mensaje: 'ok' }],
    })
    await expect(
      crearPostulacion({
        postulanteId: postulante.id,
        cupoId: cupo.id,
        documentos: [{ tipo: 'SOLICITUD_PRACTICA', urlArchivo: 'y.pdf', verificado: true, mensaje: 'ok' }],
      })
    ).rejects.toBeInstanceOf(DoublePostulationError)
  })

  it('returns null for an unknown folio', async () => {
    expect(await obtenerPorFolio('CAJB-2026-000000')).toBeNull()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- applicationService`
Expected: FAIL — `Cannot find module './applicationService'`

- [ ] **Step 3: Implement `lib/services/applicationService.ts`**

```ts
import { prisma } from '@/lib/db/prisma'
import type { Postulacion } from '@prisma/client'

export class DoublePostulationError extends Error {
  constructor() {
    super('El postulante ya tiene una postulación activa')
    this.name = 'DoublePostulationError'
  }
}

export function generarFolio(): string {
  const year = new Date().getFullYear()
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  let suffix = ''
  for (let i = 0; i < 6; i++) suffix += chars[Math.floor(Math.random() * chars.length)]
  return `CAJB-${year}-${suffix}`
}

type CrearPostulacionInput = {
  postulanteId: string
  cupoId: string
  documentos: Array<{ tipo: string; urlArchivo: string; verificado: boolean; mensaje: string }>
}

export async function crearPostulacion(input: CrearPostulacionInput): Promise<Postulacion> {
  const activa = await prisma.postulacion.findFirst({
    where: {
      postulanteId: input.postulanteId,
      estado: { in: ['PENDIENTE', 'ACEPTADO'] },
    },
  })
  if (activa) throw new DoublePostulationError()

  let folio = generarFolio()
  // Extremely unlikely collision guard: regenerate once if a folio already exists.
  const existing = await prisma.postulacion.findUnique({ where: { folio } })
  if (existing) folio = generarFolio()

  return prisma.postulacion.create({
    data: {
      folio,
      postulanteId: input.postulanteId,
      cupoId: input.cupoId,
      documentos: { create: input.documentos },
    },
  })
}

export async function obtenerPorFolio(folio: string): Promise<
  | (Postulacion & {
      documentos: { tipo: string; verificado: boolean; mensaje: string }[]
      cupo: { fecha: Date; consultorio: { nombre: string; region: string; direccion: string } }
    })
  | null
> {
  return prisma.postulacion.findUnique({
    where: { folio },
    include: {
      documentos: true,
      cupo: { include: { consultorio: true } },
    },
  })
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- applicationService`
Expected: PASS (all 4 tests)

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add applicationService with folio generation and doble-postulación guard"
```

---

## Task 8: consultorioService (listado, cupos, lista de espera)

**Files:**
- Create: `lib/services/consultorioService.ts`
- Test: `lib/services/consultorioService.test.ts`

**Interfaces:**
- Consumes: `prisma` (Task 1), `REGIONES` (Task 2).
- Produces:
  - `listarPorRegion(region: string): Promise<Consultorio[]>`
  - `obtenerOCrearCupo(consultorioId: string, fecha: Date, cuposTotales: number): Promise<CupoConsultorio>`
  - `verificarDisponibilidad(cupoId: string): Promise<{ disponible: boolean; cuposLibres: number }>`
  - `unirseAListaEspera(cupoId: string): Promise<{ posicion: number }>`
  - Used by API routes in Task 9 and the wizard step 4 (Task 13).

- [ ] **Step 1: Write the failing tests**

Create `lib/services/consultorioService.test.ts`:

```ts
import { describe, it, expect, beforeEach } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import {
  listarPorRegion,
  obtenerOCrearCupo,
  verificarDisponibilidad,
  unirseAListaEspera,
} from './consultorioService'

describe('consultorioService', () => {
  beforeEach(async () => {
    await prisma.postulacion.deleteMany()
    await prisma.cupoConsultorio.deleteMany()
    await prisma.consultorio.deleteMany()
  })

  it('lists only consultorios in the given region', async () => {
    await prisma.consultorio.create({
      data: { nombre: 'CAJ Concepción', region: 'Biobío', comuna: 'Concepción', direccion: 'x', horario: 'x', contacto: 'x' },
    })
    await prisma.consultorio.create({
      data: { nombre: 'CAJ Temuco', region: 'La Araucanía', comuna: 'Temuco', direccion: 'x', horario: 'x', contacto: 'x' },
    })
    const results = await listarPorRegion('Biobío')
    expect(results).toHaveLength(1)
    expect(results[0].nombre).toBe('CAJ Concepción')
  })

  it('reports availability when cupos remain', async () => {
    const consultorio = await prisma.consultorio.create({
      data: { nombre: 'CAJ Test', region: 'Biobío', comuna: 'Concepción', direccion: 'x', horario: 'x', contacto: 'x' },
    })
    const cupo = await obtenerOCrearCupo(consultorio.id, new Date('2026-09-01'), 2)
    const disponibilidad = await verificarDisponibilidad(cupo.id)
    expect(disponibilidad).toEqual({ disponible: true, cuposLibres: 2 })
  })

  it('reports no availability once cupos are exhausted, and assigns lista de espera position', async () => {
    const consultorio = await prisma.consultorio.create({
      data: { nombre: 'CAJ Test', region: 'Biobío', comuna: 'Concepción', direccion: 'x', horario: 'x', contacto: 'x' },
    })
    const cupo = await obtenerOCrearCupo(consultorio.id, new Date('2026-09-01'), 0)
    const disponibilidad = await verificarDisponibilidad(cupo.id)
    expect(disponibilidad).toEqual({ disponible: false, cuposLibres: 0 })

    const primero = await unirseAListaEspera(cupo.id)
    const segundo = await unirseAListaEspera(cupo.id)
    expect(primero.posicion).toBe(1)
    expect(segundo.posicion).toBe(2)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- consultorioService`
Expected: FAIL — `Cannot find module './consultorioService'`

- [ ] **Step 3: Implement `lib/services/consultorioService.ts`**

```ts
import { prisma } from '@/lib/db/prisma'
import type { Consultorio, CupoConsultorio } from '@prisma/client'

export async function listarPorRegion(region: string): Promise<Consultorio[]> {
  return prisma.consultorio.findMany({ where: { region }, orderBy: { nombre: 'asc' } })
}

export async function obtenerOCrearCupo(
  consultorioId: string,
  fecha: Date,
  cuposTotales: number
): Promise<CupoConsultorio> {
  return prisma.cupoConsultorio.upsert({
    where: { consultorioId_fecha: { consultorioId, fecha } },
    update: {},
    create: { consultorioId, fecha, cuposTotales },
  })
}

export async function verificarDisponibilidad(
  cupoId: string
): Promise<{ disponible: boolean; cuposLibres: number }> {
  const cupo = await prisma.cupoConsultorio.findUniqueOrThrow({ where: { id: cupoId } })
  const cuposLibres = cupo.cuposTotales - cupo.cuposOcupados
  return { disponible: cuposLibres > 0, cuposLibres: Math.max(cuposLibres, 0) }
}

export async function unirseAListaEspera(cupoId: string): Promise<{ posicion: number }> {
  const enEspera = await prisma.postulacion.count({
    where: { cupoId, enListaEspera: true },
  })
  return { posicion: enEspera + 1 }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- consultorioService`
Expected: PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add consultorioService with cupos and lista de espera logic"
```

---

## Task 9: Consultorios and Postulaciones API routes

**Files:**
- Create: `app/api/consultorios/route.ts`
- Create: `app/api/postulaciones/route.ts`
- Create: `app/api/postulaciones/[folio]/route.ts`

**Interfaces:**
- Consumes: `listarPorRegion`, `obtenerOCrearCupo`, `verificarDisponibilidad`, `unirseAListaEspera` (Task 8); `crearPostulacion`, `obtenerPorFolio`, `DoublePostulationError` (Task 7); `readSessionToken` (Task 3).
- Produces: `GET /api/consultorios?region=...`, `POST /api/postulaciones`, `GET /api/postulaciones/[folio]` — used by the wizard (Task 13) and seguimiento page (Task 14).

- [ ] **Step 1: Implement the consultorios route**

Create `app/api/consultorios/route.ts`:

```ts
import { NextRequest, NextResponse } from 'next/server'
import { listarPorRegion } from '@/lib/services/consultorioService'
import { REGIONES } from '@/lib/regions'

export async function GET(req: NextRequest) {
  const region = req.nextUrl.searchParams.get('region')
  if (!region || !(REGIONES as readonly string[]).includes(region)) {
    return NextResponse.json({ error: 'region inválida' }, { status: 400 })
  }
  const consultorios = await listarPorRegion(region)
  return NextResponse.json({ consultorios })
}
```

- [ ] **Step 2: Implement the postulaciones create route**

Create `app/api/postulaciones/route.ts`:

```ts
import { NextRequest, NextResponse } from 'next/server'
import { readSessionToken } from '@/lib/session'
import { prisma } from '@/lib/db/prisma'
import {
  obtenerOCrearCupo,
  verificarDisponibilidad,
  unirseAListaEspera,
} from '@/lib/services/consultorioService'
import { crearPostulacion, DoublePostulationError } from '@/lib/services/applicationService'

export async function POST(req: NextRequest) {
  const token = req.cookies.get('caj_session')?.value
  const session = token ? readSessionToken(token) : null
  if (!session || session.rol !== 'POSTULANTE') {
    return NextResponse.json({ error: 'no autenticado' }, { status: 401 })
  }

  const postulante = await prisma.postulante.findUnique({ where: { usuarioId: session.usuarioId } })
  if (!postulante) {
    return NextResponse.json({ error: 'faltan antecedentes de postulante' }, { status: 400 })
  }

  const body = await req.json()
  const { consultorioId, fecha, cuposTotales, documentos } = body as {
    consultorioId: string
    fecha: string
    cuposTotales: number
    documentos: Array<{ tipo: string; urlArchivo: string; verificado: boolean; mensaje: string }>
  }

  const cupo = await obtenerOCrearCupo(consultorioId, new Date(fecha), cuposTotales)
  const disponibilidad = await verificarDisponibilidad(cupo.id)

  try {
    if (disponibilidad.disponible) {
      const postulacion = await crearPostulacion({
        postulanteId: postulante.id,
        cupoId: cupo.id,
        documentos,
      })
      await prisma.cupoConsultorio.update({
        where: { id: cupo.id },
        data: { cuposOcupados: { increment: 1 } },
      })
      return NextResponse.json({ postulacion, enListaEspera: false })
    }

    const { posicion } = await unirseAListaEspera(cupo.id)
    const postulacion = await crearPostulacion({
      postulanteId: postulante.id,
      cupoId: cupo.id,
      documentos,
    })
    await prisma.postulacion.update({
      where: { id: postulacion.id },
      data: { enListaEspera: true, posicionEspera: posicion },
    })
    return NextResponse.json({ postulacion, enListaEspera: true, posicion })
  } catch (err) {
    if (err instanceof DoublePostulationError) {
      return NextResponse.json({ error: err.message }, { status: 409 })
    }
    throw err
  }
}
```

- [ ] **Step 3: Implement the folio lookup route**

Create `app/api/postulaciones/[folio]/route.ts`:

```ts
import { NextRequest, NextResponse } from 'next/server'
import { obtenerPorFolio } from '@/lib/services/applicationService'

export async function GET(_req: NextRequest, { params }: { params: { folio: string } }) {
  const postulacion = await obtenerPorFolio(params.folio)
  if (!postulacion) {
    return NextResponse.json({ error: 'folio no encontrado' }, { status: 404 })
  }
  return NextResponse.json({ postulacion })
}
```

- [ ] **Step 4: Verify manually with curl**

```bash
curl "http://localhost:3000/api/consultorios?region=Biobío" | head -c 300
curl "http://localhost:3000/api/postulaciones/CAJB-2026-000000"
```

Expected: first call returns JSON with 36 `consultorios`; second returns `404` with `{"error":"folio no encontrado"}`.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add consultorios and postulaciones API routes"
```

---

## Task 10: Verificación asistida de documentos

**Files:**
- Create: `lib/verificacionDocumento.ts`
- Test: `lib/verificacionDocumento.test.ts`

**Interfaces:**
- Produces: `verificarFormato(input: { nombreArchivo: string; tamanioBytes: number; tipoMime: string }): { verificado: boolean; mensaje: string }`, used by the documentos step (Task 12).

- [ ] **Step 1: Write the failing test**

Create `lib/verificacionDocumento.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { verificarFormato } from './verificacionDocumento'

describe('verificarFormato', () => {
  it('accepts a PDF under the size limit', () => {
    const r = verificarFormato({ nombreArchivo: 'certificado.pdf', tamanioBytes: 500_000, tipoMime: 'application/pdf' })
    expect(r.verificado).toBe(true)
    expect(r.mensaje).toMatch(/verificación asistida de formato/i)
  })

  it('rejects an unsupported mime type', () => {
    const r = verificarFormato({ nombreArchivo: 'notas.docx', tamanioBytes: 100_000, tipoMime: 'application/msword' })
    expect(r.verificado).toBe(false)
    expect(r.mensaje).toMatch(/formato no soportado/i)
  })

  it('rejects a file over the size limit', () => {
    const r = verificarFormato({ nombreArchivo: 'foto.jpg', tamanioBytes: 10_000_000, tipoMime: 'image/jpeg' })
    expect(r.verificado).toBe(false)
    expect(r.mensaje).toMatch(/tamaño/i)
  })

  it('rejects an empty file', () => {
    const r = verificarFormato({ nombreArchivo: 'vacio.pdf', tamanioBytes: 0, tipoMime: 'application/pdf' })
    expect(r.verificado).toBe(false)
    expect(r.mensaje).toMatch(/vacío/i)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- verificacionDocumento`
Expected: FAIL — `Cannot find module './verificacionDocumento'`

- [ ] **Step 3: Implement `lib/verificacionDocumento.ts`**

```ts
const TIPOS_PERMITIDOS = ['application/pdf', 'image/jpeg', 'image/png']
const TAMANIO_MAXIMO_BYTES = 5 * 1024 * 1024

export function verificarFormato(input: {
  nombreArchivo: string
  tamanioBytes: number
  tipoMime: string
}): { verificado: boolean; mensaje: string } {
  if (input.tamanioBytes === 0) {
    return { verificado: false, mensaje: 'El archivo está vacío.' }
  }
  if (!TIPOS_PERMITIDOS.includes(input.tipoMime)) {
    return {
      verificado: false,
      mensaje: 'Formato no soportado. Solo se aceptan PDF, JPG o PNG.',
    }
  }
  if (input.tamanioBytes > TAMANIO_MAXIMO_BYTES) {
    return { verificado: false, mensaje: 'El archivo supera el tamaño máximo de 5 MB.' }
  }
  return {
    verificado: true,
    mensaje: 'Verificación asistida de formato aprobada. Sujeto a validación final humana.',
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- verificacionDocumento`
Expected: PASS (4 tests)

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add simulated document format verification"
```

---

## Task 11: Postulación wizard — steps 1 & 2 (datos personales, académicos)

**Files:**
- Create: `components/postulacion/StepDatosPersonales.tsx`
- Create: `components/postulacion/StepAcademico.tsx`
- Test: `components/postulacion/StepDatosPersonales.test.tsx`
- Test: `components/postulacion/StepAcademico.test.tsx`

**Interfaces:**
- Produces: `StepDatosPersonales({ value, onChange, onNext }: StepProps<DatosPersonales>)` and `StepAcademico({ value, onChange, onNext, onBack }: StepProps<DatosAcademicos>)`, consumed by the wizard orchestrator (Task 13).
- `DatosPersonales = { nombre: string; apellido: string; rut: string; fechaNacimiento: string; domicilio: string; comuna: string; telefono: string; email: string }`
- `DatosAcademicos = { universidad: string; sede: string; situacionAcademica: 'EGRESADO' | 'LICENCIADO'; anioEgreso: string }`

- [ ] **Step 1: Write the failing tests**

Create `components/postulacion/StepDatosPersonales.test.tsx`:

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { StepDatosPersonales } from './StepDatosPersonales'

const emptyValue = {
  nombre: '', apellido: '', rut: '', fechaNacimiento: '', domicilio: '', comuna: '', telefono: '', email: '',
}

describe('StepDatosPersonales', () => {
  it('calls onNext with the entered values when the form is valid', () => {
    const onNext = vi.fn()
    render(<StepDatosPersonales value={emptyValue} onChange={() => {}} onNext={onNext} />)

    fireEvent.change(screen.getByLabelText(/nombre/i), { target: { value: 'Ana' } })
    fireEvent.change(screen.getByLabelText(/apellido/i), { target: { value: 'Soto' } })
    fireEvent.change(screen.getByLabelText(/rut/i), { target: { value: '11.111.111-1' } })
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'ana@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: /siguiente/i }))

    expect(onNext).toHaveBeenCalled()
  })

  it('blocks advancing when required fields are empty', () => {
    const onNext = vi.fn()
    render(<StepDatosPersonales value={emptyValue} onChange={() => {}} onNext={onNext} />)
    fireEvent.click(screen.getByRole('button', { name: /siguiente/i }))
    expect(onNext).not.toHaveBeenCalled()
    expect(screen.getByText(/completa los campos requeridos/i)).toBeInTheDocument()
  })
})
```

Create `components/postulacion/StepAcademico.test.tsx`:

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { StepAcademico } from './StepAcademico'

const emptyValue = { universidad: '', sede: '', situacionAcademica: 'EGRESADO' as const, anioEgreso: '' }

describe('StepAcademico', () => {
  it('calls onNext when required fields are filled', () => {
    const onNext = vi.fn()
    render(<StepAcademico value={emptyValue} onChange={() => {}} onNext={onNext} onBack={() => {}} />)
    fireEvent.change(screen.getByLabelText(/universidad/i), { target: { value: 'UDD' } })
    fireEvent.change(screen.getByLabelText(/sede/i), { target: { value: 'Concepción' } })
    fireEvent.click(screen.getByRole('button', { name: /siguiente/i }))
    expect(onNext).toHaveBeenCalled()
  })

  it('calls onBack when the back button is pressed', () => {
    const onBack = vi.fn()
    render(<StepAcademico value={emptyValue} onChange={() => {}} onNext={() => {}} onBack={onBack} />)
    fireEvent.click(screen.getByRole('button', { name: /atrás/i }))
    expect(onBack).toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- StepDatosPersonales StepAcademico`
Expected: FAIL — modules not found

- [ ] **Step 3: Implement `components/postulacion/StepDatosPersonales.tsx`**

```tsx
'use client'

import { useState } from 'react'

export type DatosPersonales = {
  nombre: string
  apellido: string
  rut: string
  fechaNacimiento: string
  domicilio: string
  comuna: string
  telefono: string
  email: string
}

export function StepDatosPersonales({
  value,
  onChange,
  onNext,
}: {
  value: DatosPersonales
  onChange: (v: DatosPersonales) => void
  onNext: () => void
}) {
  const [error, setError] = useState<string | null>(null)

  function set<K extends keyof DatosPersonales>(key: K, v: string) {
    onChange({ ...value, [key]: v })
  }

  function submit() {
    const required: (keyof DatosPersonales)[] = ['nombre', 'apellido', 'rut', 'email']
    if (required.some((k) => !value[k])) {
      setError('Completa los campos requeridos.')
      return
    }
    setError(null)
    onNext()
  }

  return (
    <div className="font-sans space-y-3">
      <h2 className="font-serif text-xl text-caj-navy">Datos personales</h2>
      <label htmlFor="nombre">Nombre</label>
      <input id="nombre" value={value.nombre} onChange={(e) => set('nombre', e.target.value)} className="w-full border rounded px-3 py-2" />
      <label htmlFor="apellido">Apellido</label>
      <input id="apellido" value={value.apellido} onChange={(e) => set('apellido', e.target.value)} className="w-full border rounded px-3 py-2" />
      <label htmlFor="rut">RUT</label>
      <input id="rut" value={value.rut} onChange={(e) => set('rut', e.target.value)} className="w-full border rounded px-3 py-2" />
      <label htmlFor="fechaNacimiento">Fecha de nacimiento</label>
      <input id="fechaNacimiento" type="date" value={value.fechaNacimiento} onChange={(e) => set('fechaNacimiento', e.target.value)} className="w-full border rounded px-3 py-2" />
      <label htmlFor="domicilio">Domicilio</label>
      <input id="domicilio" value={value.domicilio} onChange={(e) => set('domicilio', e.target.value)} className="w-full border rounded px-3 py-2" />
      <label htmlFor="comuna">Comuna</label>
      <input id="comuna" value={value.comuna} onChange={(e) => set('comuna', e.target.value)} className="w-full border rounded px-3 py-2" />
      <label htmlFor="telefono">Teléfono</label>
      <input id="telefono" value={value.telefono} onChange={(e) => set('telefono', e.target.value)} className="w-full border rounded px-3 py-2" />
      <label htmlFor="email">Email</label>
      <input id="email" value={value.email} onChange={(e) => set('email', e.target.value)} className="w-full border rounded px-3 py-2" />
      {error && <p className="text-red-600 text-sm">{error}</p>}
      <button onClick={submit} className="bg-caj-blue text-white rounded px-4 py-2">Siguiente</button>
    </div>
  )
}
```

- [ ] **Step 4: Implement `components/postulacion/StepAcademico.tsx`**

```tsx
'use client'

import { useState } from 'react'

export type DatosAcademicos = {
  universidad: string
  sede: string
  situacionAcademica: 'EGRESADO' | 'LICENCIADO'
  anioEgreso: string
}

export function StepAcademico({
  value,
  onChange,
  onNext,
  onBack,
}: {
  value: DatosAcademicos
  onChange: (v: DatosAcademicos) => void
  onNext: () => void
  onBack: () => void
}) {
  const [error, setError] = useState<string | null>(null)

  function set<K extends keyof DatosAcademicos>(key: K, v: DatosAcademicos[K]) {
    onChange({ ...value, [key]: v })
  }

  function submit() {
    if (!value.universidad || !value.sede) {
      setError('Completa los campos requeridos.')
      return
    }
    setError(null)
    onNext()
  }

  return (
    <div className="font-sans space-y-3">
      <h2 className="font-serif text-xl text-caj-navy">Antecedentes académicos</h2>
      <label htmlFor="universidad">Universidad</label>
      <input id="universidad" value={value.universidad} onChange={(e) => set('universidad', e.target.value)} className="w-full border rounded px-3 py-2" />
      <label htmlFor="sede">Sede</label>
      <input id="sede" value={value.sede} onChange={(e) => set('sede', e.target.value)} className="w-full border rounded px-3 py-2" />
      <label htmlFor="situacionAcademica">Situación académica</label>
      <select
        id="situacionAcademica"
        value={value.situacionAcademica}
        onChange={(e) => set('situacionAcademica', e.target.value as DatosAcademicos['situacionAcademica'])}
        className="w-full border rounded px-3 py-2"
      >
        <option value="EGRESADO">Egresado</option>
        <option value="LICENCIADO">Licenciado</option>
      </select>
      <label htmlFor="anioEgreso">Año de egreso</label>
      <input id="anioEgreso" value={value.anioEgreso} onChange={(e) => set('anioEgreso', e.target.value)} className="w-full border rounded px-3 py-2" />
      {error && <p className="text-red-600 text-sm">{error}</p>}
      <div className="flex gap-3">
        <button onClick={onBack} className="border border-caj-navy text-caj-navy rounded px-4 py-2">Atrás</button>
        <button onClick={submit} className="bg-caj-blue text-white rounded px-4 py-2">Siguiente</button>
      </div>
    </div>
  )
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `npm test -- StepDatosPersonales StepAcademico`
Expected: PASS (4 tests total)

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: add wizard steps 1-2 (datos personales, académicos)"
```

---

## Task 12: Postulación wizard — step 3 (documentos)

**Files:**
- Create: `components/postulacion/StepDocumentos.tsx`
- Test: `components/postulacion/StepDocumentos.test.tsx`

**Interfaces:**
- Consumes: `verificarFormato` (Task 10).
- Produces: `StepDocumentos({ value, onChange, onNext, onBack })`, consumed by the wizard orchestrator (Task 13). `value: DocumentoUI[]` where `DocumentoUI = { tipo: string; nombreArchivo: string; tamanioBytes: number; tipoMime: string; verificado: boolean; mensaje: string }`.

- [ ] **Step 1: Write the failing test**

Create `components/postulacion/StepDocumentos.test.tsx`:

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { StepDocumentos } from './StepDocumentos'

function makeFile(name: string, type: string, sizeBytes: number) {
  const file = new File([new Uint8Array(sizeBytes)], name, { type })
  return file
}

describe('StepDocumentos', () => {
  it('marks an uploaded PDF as verified and shows the assisted-verification message', async () => {
    const onChange = vi.fn()
    render(<StepDocumentos value={[]} onChange={onChange} onNext={() => {}} onBack={() => {}} />)

    const input = screen.getByLabelText(/solicitud de práctica/i)
    fireEvent.change(input, { target: { files: [makeFile('solicitud.pdf', 'application/pdf', 1000)] } })

    expect(onChange).toHaveBeenCalledWith([
      expect.objectContaining({ tipo: 'SOLICITUD_PRACTICA', verificado: true }),
    ])
  })

  it('blocks advancing until every required document is verified', () => {
    const onNext = vi.fn()
    render(<StepDocumentos value={[]} onChange={() => {}} onNext={onNext} onBack={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: /siguiente/i }))
    expect(onNext).not.toHaveBeenCalled()
    expect(screen.getByText(/sube y verifica todos los documentos/i)).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- StepDocumentos`
Expected: FAIL — module not found

- [ ] **Step 3: Implement `components/postulacion/StepDocumentos.tsx`**

```tsx
'use client'

import { useState } from 'react'
import { verificarFormato } from '@/lib/verificacionDocumento'

export type DocumentoUI = {
  tipo: string
  nombreArchivo: string
  tamanioBytes: number
  tipoMime: string
  verificado: boolean
  mensaje: string
}

const REQUERIDOS: { tipo: string; etiqueta: string }[] = [
  { tipo: 'SOLICITUD_PRACTICA', etiqueta: 'Solicitud de práctica' },
  { tipo: 'CERTIFICADO_EGRESO', etiqueta: 'Certificado de egreso' },
  { tipo: 'CEDULA', etiqueta: 'Cédula de identidad' },
  { tipo: 'FOTOGRAFIA', etiqueta: 'Fotografía' },
]

export function StepDocumentos({
  value,
  onChange,
  onNext,
  onBack,
}: {
  value: DocumentoUI[]
  onChange: (v: DocumentoUI[]) => void
  onNext: () => void
  onBack: () => void
}) {
  const [error, setError] = useState<string | null>(null)

  function handleFile(tipo: string, file: File) {
    const resultado = verificarFormato({
      nombreArchivo: file.name,
      tamanioBytes: file.size,
      tipoMime: file.type,
    })
    const siguiente = value.filter((d) => d.tipo !== tipo)
    siguiente.push({
      tipo,
      nombreArchivo: file.name,
      tamanioBytes: file.size,
      tipoMime: file.type,
      verificado: resultado.verificado,
      mensaje: resultado.mensaje,
    })
    onChange(siguiente)
  }

  function submit() {
    const todosVerificados = REQUERIDOS.every((r) =>
      value.some((d) => d.tipo === r.tipo && d.verificado)
    )
    if (!todosVerificados) {
      setError('Sube y verifica todos los documentos requeridos.')
      return
    }
    setError(null)
    onNext()
  }

  return (
    <div className="font-sans space-y-4">
      <h2 className="font-serif text-xl text-caj-navy">Documentos</h2>
      {REQUERIDOS.map((r) => {
        const doc = value.find((d) => d.tipo === r.tipo)
        return (
          <div key={r.tipo}>
            <label htmlFor={r.tipo}>{r.etiqueta}</label>
            <input
              id={r.tipo}
              type="file"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) handleFile(r.tipo, file)
              }}
              className="block"
            />
            {doc && (
              <p className={doc.verificado ? 'text-green-700 text-sm' : 'text-red-600 text-sm'}>
                {doc.mensaje}
              </p>
            )}
          </div>
        )
      })}
      {error && <p className="text-red-600 text-sm">{error}</p>}
      <div className="flex gap-3">
        <button onClick={onBack} className="border border-caj-navy text-caj-navy rounded px-4 py-2">Atrás</button>
        <button onClick={submit} className="bg-caj-blue text-white rounded px-4 py-2">Siguiente</button>
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- StepDocumentos`
Expected: PASS (2 tests)

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add wizard step 3 (documentos con verificación asistida)"
```

---

## Task 13: Postulación wizard — step 4 (consultorio + cupos) and orchestrator

**Files:**
- Create: `components/postulacion/StepConsultorio.tsx`
- Create: `app/postulacion/page.tsx`
- Test: `components/postulacion/StepConsultorio.test.tsx`

**Interfaces:**
- Consumes: `REGIONES` (Task 2), `GET /api/consultorios`, `POST /api/postulaciones` (Task 9), all step components (Tasks 11-12).
- Produces: the full `/postulacion` page; on success, redirects to `/seguimiento/[folio]`.

- [ ] **Step 1: Write the failing test for the region → consultorio selector**

Create `components/postulacion/StepConsultorio.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { StepConsultorio } from './StepConsultorio'

describe('StepConsultorio', () => {
  beforeEach(() => {
    global.fetch = vi.fn(async (url: string) => {
      if (url.toString().includes('/api/consultorios')) {
        return {
          ok: true,
          json: async () => ({ consultorios: [{ id: 'c1', nombre: 'CAJ Concepción' }] }),
        } as Response
      }
      throw new Error(`unexpected fetch: ${url}`)
    }) as unknown as typeof fetch
  })

  it('lists all 6 regions and loads consultorios after picking one', async () => {
    render(
      <StepConsultorio
        value={{ region: '', consultorioId: '', fecha: '' }}
        onChange={() => {}}
        onSubmit={() => {}}
        onBack={() => {}}
      />
    )

    const regionSelect = screen.getByLabelText(/región/i)
    ;['Biobío', 'Ñuble', 'La Araucanía', 'Los Ríos', 'Los Lagos', 'Aysén'].forEach((r) => {
      expect(screen.getByRole('option', { name: r })).toBeInTheDocument()
    })

    fireEvent.change(regionSelect, { target: { value: 'Biobío' } })

    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'CAJ Concepción' })).toBeInTheDocument()
    })
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- StepConsultorio`
Expected: FAIL — module not found

- [ ] **Step 3: Implement `components/postulacion/StepConsultorio.tsx`**

```tsx
'use client'

import { useEffect, useState } from 'react'
import { REGIONES } from '@/lib/regions'

export type SeleccionConsultorio = { region: string; consultorioId: string; fecha: string }

type ConsultorioOpcion = { id: string; nombre: string }

export function StepConsultorio({
  value,
  onChange,
  onSubmit,
  onBack,
}: {
  value: SeleccionConsultorio
  onChange: (v: SeleccionConsultorio) => void
  onSubmit: () => void
  onBack: () => void
}) {
  const [opciones, setOpciones] = useState<ConsultorioOpcion[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!value.region) {
      setOpciones([])
      return
    }
    fetch(`/api/consultorios?region=${encodeURIComponent(value.region)}`)
      .then((r) => r.json())
      .then((data) => setOpciones(data.consultorios ?? []))
  }, [value.region])

  function submit() {
    if (!value.region || !value.consultorioId || !value.fecha) {
      setError('Selecciona región, consultorio y fecha.')
      return
    }
    setError(null)
    onSubmit()
  }

  return (
    <div className="font-sans space-y-3">
      <h2 className="font-serif text-xl text-caj-navy">Consultorio jurídico de preferencia</h2>

      <label htmlFor="region">Región</label>
      <select
        id="region"
        value={value.region}
        onChange={(e) => onChange({ ...value, region: e.target.value, consultorioId: '' })}
        className="w-full border rounded px-3 py-2"
      >
        <option value="">Selecciona una región</option>
        {REGIONES.map((r) => (
          <option key={r} value={r}>{r}</option>
        ))}
      </select>

      <label htmlFor="consultorio">Consultorio</label>
      <select
        id="consultorio"
        value={value.consultorioId}
        onChange={(e) => onChange({ ...value, consultorioId: e.target.value })}
        className="w-full border rounded px-3 py-2"
        disabled={!value.region}
      >
        <option value="">Selecciona un consultorio</option>
        {opciones.map((c) => (
          <option key={c.id} value={c.id}>{c.nombre}</option>
        ))}
      </select>

      <label htmlFor="fecha">Fecha deseada</label>
      <input
        id="fecha"
        type="date"
        value={value.fecha}
        onChange={(e) => onChange({ ...value, fecha: e.target.value })}
        className="w-full border rounded px-3 py-2"
      />

      {error && <p className="text-red-600 text-sm">{error}</p>}

      <div className="flex gap-3">
        <button onClick={onBack} className="border border-caj-navy text-caj-navy rounded px-4 py-2">Atrás</button>
        <button onClick={submit} className="bg-caj-blue text-white rounded px-4 py-2">Postular</button>
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- StepConsultorio`
Expected: PASS

- [ ] **Step 5: Implement the wizard orchestrator page**

Create `app/postulacion/page.tsx`:

```tsx
'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { StepDatosPersonales, type DatosPersonales } from '@/components/postulacion/StepDatosPersonales'
import { StepAcademico, type DatosAcademicos } from '@/components/postulacion/StepAcademico'
import { StepDocumentos, type DocumentoUI } from '@/components/postulacion/StepDocumentos'
import { StepConsultorio, type SeleccionConsultorio } from '@/components/postulacion/StepConsultorio'

export default function PostulacionPage() {
  const router = useRouter()
  const [paso, setPaso] = useState(1)
  const [personales, setPersonales] = useState<DatosPersonales>({
    nombre: '', apellido: '', rut: '', fechaNacimiento: '', domicilio: '', comuna: '', telefono: '', email: '',
  })
  const [academicos, setAcademicos] = useState<DatosAcademicos>({
    universidad: '', sede: '', situacionAcademica: 'EGRESADO', anioEgreso: '',
  })
  const [documentos, setDocumentos] = useState<DocumentoUI[]>([])
  const [consultorio, setConsultorio] = useState<SeleccionConsultorio>({ region: '', consultorioId: '', fecha: '' })
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)

  async function enviar() {
    setErrorEnvio(null)
    const res = await fetch('/api/postulaciones', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        consultorioId: consultorio.consultorioId,
        fecha: consultorio.fecha,
        cuposTotales: 5,
        documentos: documentos.map((d) => ({
          tipo: d.tipo,
          urlArchivo: d.nombreArchivo,
          verificado: d.verificado,
          mensaje: d.mensaje,
        })),
      }),
    })
    if (!res.ok) {
      const data = await res.json()
      setErrorEnvio(data.error ?? 'No se pudo enviar la postulación.')
      return
    }
    const data = await res.json()
    router.push(`/seguimiento/${data.postulacion.folio}`)
  }

  return (
    <main className="min-h-screen bg-white p-6 max-w-2xl mx-auto">
      {errorEnvio && <p className="text-red-600 mb-4">{errorEnvio}</p>}
      {paso === 1 && (
        <StepDatosPersonales value={personales} onChange={setPersonales} onNext={() => setPaso(2)} />
      )}
      {paso === 2 && (
        <StepAcademico value={academicos} onChange={setAcademicos} onNext={() => setPaso(3)} onBack={() => setPaso(1)} />
      )}
      {paso === 3 && (
        <StepDocumentos value={documentos} onChange={setDocumentos} onNext={() => setPaso(4)} onBack={() => setPaso(2)} />
      )}
      {paso === 4 && (
        <StepConsultorio value={consultorio} onChange={setConsultorio} onSubmit={enviar} onBack={() => setPaso(3)} />
      )}
    </main>
  )
}
```

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: add wizard step 4 (consultorio) and postulación orchestrator page"
```

---

## Task 14: Seguimiento por folio

**Files:**
- Create: `components/seguimiento/Timeline.tsx`
- Create: `app/seguimiento/[folio]/page.tsx`
- Test: `components/seguimiento/Timeline.test.tsx`

**Interfaces:**
- Consumes: `GET /api/postulaciones/[folio]` (Task 9).
- Produces: `Timeline({ estado, enListaEspera, posicionEspera, motivoRechazo, inicioFecha, inicioHora, inicioLugar })`, rendered by the `/seguimiento/[folio]` page.

- [ ] **Step 1: Write the failing test**

Create `components/seguimiento/Timeline.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Timeline } from './Timeline'

describe('Timeline', () => {
  it('shows pendiente state', () => {
    render(<Timeline estado="PENDIENTE" enListaEspera={false} />)
    expect(screen.getByText(/pendiente/i)).toBeInTheDocument()
  })

  it('shows aceptado state with inicio details', () => {
    render(
      <Timeline
        estado="ACEPTADO"
        enListaEspera={false}
        inicioFecha="2026-09-01"
        inicioHora="09:00"
        inicioLugar="CAJ Concepción"
      />
    )
    expect(screen.getByText(/aceptado/i)).toBeInTheDocument()
    expect(screen.getByText(/caj concepción/i)).toBeInTheDocument()
  })

  it('shows rechazado state with motivo', () => {
    render(<Timeline estado="RECHAZADO" enListaEspera={false} motivoRechazo="Documentos incompletos" />)
    expect(screen.getByText(/rechazado/i)).toBeInTheDocument()
    expect(screen.getByText(/documentos incompletos/i)).toBeInTheDocument()
  })

  it('shows lista de espera position when applicable', () => {
    render(<Timeline estado="PENDIENTE" enListaEspera={true} posicionEspera={3} />)
    expect(screen.getByText(/lista de espera/i)).toBeInTheDocument()
    expect(screen.getByText(/posición 3/i)).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- Timeline`
Expected: FAIL — module not found

- [ ] **Step 3: Implement `components/seguimiento/Timeline.tsx`**

```tsx
export function Timeline({
  estado,
  enListaEspera,
  posicionEspera,
  motivoRechazo,
  inicioFecha,
  inicioHora,
  inicioLugar,
}: {
  estado: 'PENDIENTE' | 'ACEPTADO' | 'RECHAZADO'
  enListaEspera: boolean
  posicionEspera?: number
  motivoRechazo?: string
  inicioFecha?: string
  inicioHora?: string
  inicioLugar?: string
}) {
  return (
    <div className="font-sans space-y-4">
      <h2 className="font-serif text-xl text-caj-navy">Estado: {estado === 'PENDIENTE' ? 'Pendiente' : estado === 'ACEPTADO' ? 'Aceptado' : 'Rechazado'}</h2>

      {enListaEspera && posicionEspera !== undefined && (
        <p className="text-caj-blue">En lista de espera — posición {posicionEspera}.</p>
      )}

      {estado === 'ACEPTADO' && (
        <div className="bg-caj-navy/5 border border-caj-navy rounded p-4">
          <p>Día de inicio: {inicioFecha ?? 'por confirmar'}</p>
          <p>Hora de inicio: {inicioHora ?? 'por confirmar'}</p>
          <p>Lugar de presentación: {inicioLugar ?? 'por confirmar'}</p>
        </div>
      )}

      {estado === 'RECHAZADO' && (
        <div className="bg-red-50 border border-red-300 rounded p-4">
          <p>Motivo del rechazo: {motivoRechazo ?? 'No especificado'}</p>
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- Timeline`
Expected: PASS (4 tests)

- [ ] **Step 5: Implement the seguimiento page**

Create `app/seguimiento/[folio]/page.tsx`:

```tsx
import { notFound } from 'next/navigation'
import { Timeline } from '@/components/seguimiento/Timeline'

async function fetchPostulacion(folio: string) {
  const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL ?? 'http://localhost:3000'}/api/postulaciones/${folio}`, {
    cache: 'no-store',
  })
  if (res.status === 404) return null
  return res.json()
}

export default async function SeguimientoPage({ params }: { params: { folio: string } }) {
  const data = await fetchPostulacion(params.folio)
  if (!data) notFound()

  const { postulacion } = data

  return (
    <main className="min-h-screen bg-white p-6 max-w-2xl mx-auto">
      <p className="font-sans text-sm text-caj-blue mb-2">Folio {postulacion.folio}</p>
      <Timeline
        estado={postulacion.estado}
        enListaEspera={postulacion.enListaEspera}
        posicionEspera={postulacion.posicionEspera ?? undefined}
        motivoRechazo={postulacion.motivoRechazo ?? undefined}
        inicioFecha={postulacion.inicioFecha ?? undefined}
        inicioHora={postulacion.inicioHora ?? undefined}
        inicioLugar={postulacion.inicioLugar ?? undefined}
      />
    </main>
  )
}
```

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: add seguimiento por folio page and Timeline component"
```

---

## Task 15: Portal público page

**Files:**
- Create: `components/portal/Header.tsx`
- Create: `components/portal/Hero.tsx`
- Create: `components/portal/GuiaPractica.tsx`
- Create: `components/portal/ComoFunciona.tsx`
- Create: `components/portal/Footer.tsx`
- Modify: `app/page.tsx`
- Test: `app/page.test.tsx`

**Interfaces:**
- Produces: the `/` portal page assembled from the components above, with the ClaveÚnica CTA linking to `/login`, matching the section order defined in the design spec.

- [ ] **Step 1: Write the failing test for section order and removed content**

Create `app/page.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import Page from './page'

describe('Portal público', () => {
  it('does not render the removed sections', () => {
    render(<Page />)
    expect(screen.queryByText(/tu hora de atención/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/interés ciudadano/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/dónde enviar la documentación/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /crear cuenta/i })).not.toBeInTheDocument()
  })

  it('keeps the guía de práctica cards that were not removed', () => {
    render(<Page />)
    expect(screen.getByText(/información relevante/i)).toBeInTheDocument()
    expect(screen.getByText(/documentos de postulación/i)).toBeInTheDocument()
    expect(screen.getByText(/en qué lugares puedo realizar mi práctica/i)).toBeInTheDocument()
    expect(screen.getByText(/preguntas frecuentes/i)).toBeInTheDocument()
  })

  it('renders the ClaveÚnica CTA as the last interactive element, after Cómo funciona', () => {
    render(<Page />)
    const comoFunciona = screen.getByText(/¿cómo funciona\?/i)
    const cta = screen.getByRole('link', { name: /ingresar con clave.?única/i })
    expect(comoFunciona.compareDocumentPosition(cta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('does not render a login button in the header', () => {
    render(<Page />)
    expect(screen.queryByRole('link', { name: /iniciar sesión/i })).not.toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- app/page`
Expected: FAIL — current placeholder `app/page.tsx` doesn't match

- [ ] **Step 3: Implement the portal components**

Create `components/portal/Header.tsx`:

```tsx
export function Header() {
  return (
    <header className="bg-caj-navy text-white p-4 flex items-center gap-3">
      <span className="text-2xl">⚖️</span>
      <div>
        <p className="font-serif font-bold">Corporación de Asistencia Judicial</p>
        <p className="text-xs text-caj-gold">BIOBÍO · MINISTERIO DE JUSTICIA</p>
      </div>
    </header>
  )
}
```

Create `components/portal/Hero.tsx`:

```tsx
export function Hero() {
  return (
    <section className="bg-caj-navy text-white px-6 py-16 text-center">
      <p className="inline-block border border-caj-gold text-caj-gold rounded-full px-4 py-1 text-sm mb-6">
        Información oficial · Región del Biobío
      </p>
      <h1 className="font-serif text-4xl font-bold mb-4">Portal de Postulación de Prácticas de Derecho</h1>
      <p className="text-lg">Corporación de Asistencia Judicial del Biobío</p>
    </section>
  )
}
```

Create `components/portal/GuiaPractica.tsx`:

```tsx
const TARJETAS = [
  { titulo: 'Información relevante', desc: 'Requisitos, plazos y condiciones generales.' },
  { titulo: 'Documentos de postulación', desc: 'Listado y formatos descargables.' },
  { titulo: '¿En qué lugares puedo realizar mi práctica?', desc: 'Áreas, instituciones y modalidades disponibles.' },
  { titulo: 'Preguntas frecuentes', desc: 'Respuestas rápidas a dudas comunes.' },
]

export function GuiaPractica() {
  return (
    <section className="px-6 py-12 max-w-3xl mx-auto">
      <h2 className="font-serif text-3xl text-caj-navy mb-2">Guía de Práctica Profesional</h2>
      <p className="text-gray-600 mb-6">Información oficial de la Corporación de Asistencia Judicial</p>
      <div className="space-y-4">
        {TARJETAS.map((t) => (
          <div key={t.titulo} className="border rounded-lg p-4">
            <h3 className="font-sans font-semibold text-caj-blue">{t.titulo}</h3>
            <p className="text-gray-600 text-sm">{t.desc}</p>
          </div>
        ))}
      </div>
    </section>
  )
}
```

Create `components/portal/ComoFunciona.tsx`:

```tsx
const PASOS = [
  { n: '01', titulo: 'Ingresa con ClaveÚnica', desc: 'Autentícate con tu ClaveÚnica y completa tu postulación en línea.' },
  { n: '02', titulo: 'Sube los documentos', desc: 'Adjunta solicitud, certificado de egreso, cédula y fotografía.' },
  { n: '03', titulo: 'La CAJ revisa', desc: 'Un funcionario valida tus antecedentes y registra observaciones.' },
  { n: '04', titulo: 'Recibe el resultado', desc: 'Conoce el estado en tiempo real y haz seguimiento del proceso.' },
]

export function ComoFunciona() {
  return (
    <section className="bg-gray-50 px-6 py-12">
      <div className="max-w-3xl mx-auto">
        <p className="text-caj-blue font-sans text-sm tracking-wide mb-1">PROCESO DE POSTULACIÓN EN LÍNEA</p>
        <h2 className="font-serif text-3xl text-caj-navy mb-6">¿Cómo funciona?</h2>
        <div className="space-y-4">
          {PASOS.map((p) => (
            <div key={p.n} className="bg-white border rounded-lg p-4">
              <p className="text-caj-gold font-serif text-2xl font-bold">{p.n}</p>
              <h3 className="font-sans font-semibold text-caj-navy">{p.titulo}</h3>
              <p className="text-gray-600 text-sm">{p.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
```

Create `components/portal/Footer.tsx`:

```tsx
export function Footer() {
  return (
    <footer className="bg-caj-navy text-white px-6 py-10">
      <p className="font-serif font-bold">Corporación de Asistencia Judicial</p>
      <p className="text-caj-gold text-xs mb-4">BIOBÍO · MINISTERIO DE JUSTICIA</p>
      <p className="text-sm mb-4">
        Corporación de Asistencia Judicial Región del Biobío. Servicio público relacionado con el
        Ministerio de Justicia y Derechos Humanos.
      </p>
      <p className="text-caj-gold text-xs uppercase mb-1">Contacto</p>
      <p className="text-sm">Freire N° 1220, Concepción</p>
      <p className="text-sm">oirs@cajbiobio.cl</p>
    </footer>
  )
}
```

- [ ] **Step 4: Implement `app/page.tsx` with the CTA in the last position**

```tsx
import Link from 'next/link'
import { Header } from '@/components/portal/Header'
import { Hero } from '@/components/portal/Hero'
import { GuiaPractica } from '@/components/portal/GuiaPractica'
import { ComoFunciona } from '@/components/portal/ComoFunciona'
import { Footer } from '@/components/portal/Footer'

export default function Page() {
  return (
    <main>
      <Header />
      <Hero />
      <GuiaPractica />
      <ComoFunciona />
      <section className="px-6 py-12 text-center">
        <Link
          href="/login"
          className="inline-block bg-caj-navy text-white font-sans rounded px-8 py-3 text-lg"
        >
          Ingresar con ClaveÚnica
        </Link>
      </section>
      <Footer />
    </main>
  )
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npm test -- app/page`
Expected: PASS (4 tests)

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: add public portal page with reordered ClaveÚnica CTA"
```

---

## Task 16: Guards — sesión expirada y doble postulación

**Files:**
- Modify: `app/postulacion/page.tsx` (Task 13) — add a server-side guard before rendering
- Create: `app/postulacion/guard.ts`
- Test: `app/postulacion/guard.test.ts`

**Interfaces:**
- Consumes: `readSessionToken` (Task 3), `prisma` (Task 1).
- Produces: `resolvePostulacionAccess(cookieValue: string | undefined): Promise<{ ok: true } | { ok: false; redirectTo: string }>`, used by `app/postulacion/page.tsx`.

- [ ] **Step 1: Write the failing test**

Create `app/postulacion/guard.test.ts`:

```ts
import { describe, it, expect, beforeEach } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { createSessionToken } from '@/lib/session'
import { resolvePostulacionAccess } from './guard'

describe('resolvePostulacionAccess', () => {
  beforeEach(async () => {
    await prisma.postulacion.deleteMany()
    await prisma.cupoConsultorio.deleteMany()
    await prisma.consultorio.deleteMany()
    await prisma.postulante.deleteMany()
    await prisma.usuario.deleteMany()
  })

  it('redirects to /login when there is no session cookie', async () => {
    const result = await resolvePostulacionAccess(undefined)
    expect(result).toEqual({ ok: false, redirectTo: '/login' })
  })

  it('redirects to /login when the token is invalid', async () => {
    const result = await resolvePostulacionAccess('garbage')
    expect(result).toEqual({ ok: false, redirectTo: '/login' })
  })

  it('allows access for a postulante with no active postulación', async () => {
    const usuario = await prisma.usuario.create({
      data: { rut: 'r1', nombre: 'Ana', rol: 'POSTULANTE' },
    })
    const token = createSessionToken({ usuarioId: usuario.id, rol: 'POSTULANTE' })
    const result = await resolvePostulacionAccess(token)
    expect(result).toEqual({ ok: true })
  })

  it('redirects to /seguimiento/[folio] when a postulación is already PENDIENTE', async () => {
    const usuario = await prisma.usuario.create({
      data: { rut: 'r2', nombre: 'Ana', rol: 'POSTULANTE' },
    })
    const postulante = await prisma.postulante.create({
      data: {
        usuarioId: usuario.id, apellido: 'Soto', fechaNacimiento: new Date('2000-01-01'),
        domicilio: 'x', comuna: 'x', telefono: 'x', email: 'x', universidad: 'x', sede: 'x',
        situacionAcademica: 'EGRESADO',
      },
    })
    const consultorio = await prisma.consultorio.create({
      data: { nombre: 'x', region: 'Biobío', comuna: 'x', direccion: 'x', horario: 'x', contacto: 'x' },
    })
    const cupo = await prisma.cupoConsultorio.create({
      data: { consultorioId: consultorio.id, fecha: new Date('2026-08-01'), cuposTotales: 1 },
    })
    await prisma.postulacion.create({
      data: { folio: 'CAJB-2026-AAAAAA', postulanteId: postulante.id, cupoId: cupo.id },
    })

    const token = createSessionToken({ usuarioId: usuario.id, rol: 'POSTULANTE' })
    const result = await resolvePostulacionAccess(token)
    expect(result).toEqual({ ok: false, redirectTo: '/seguimiento/CAJB-2026-AAAAAA' })
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- guard`
Expected: FAIL — module not found

- [ ] **Step 3: Implement `app/postulacion/guard.ts`**

```ts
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- guard`
Expected: PASS (4 tests)

- [ ] **Step 5: Wire the guard into the page**

Modify `app/postulacion/page.tsx` — convert the default export to a server component wrapper that calls the guard, and rename the existing client component:

```tsx
import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { resolvePostulacionAccess } from './guard'
import { PostulacionWizard } from './PostulacionWizard'

export default async function PostulacionPage() {
  const token = cookies().get('caj_session')?.value
  const access = await resolvePostulacionAccess(token)
  if (!access.ok) redirect(access.redirectTo)
  return <PostulacionWizard />
}
```

Move the entire previous client-component body of `app/postulacion/page.tsx` (from Task 13) into a new file `app/postulacion/PostulacionWizard.tsx`, keeping the `'use client'` directive and renaming the default export to `export function PostulacionWizard()`.

- [ ] **Step 6: Verify manually**

```bash
curl -i http://localhost:3000/postulacion
```

Expected: `307` redirect to `/login` when no session cookie is sent.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: guard /postulacion against missing session and doble-postulación"
```

---

## Task 17: End-to-end manual verification

**Files:**
- Create: `docs/superpowers/plans/2026-07-04-fase1-postulante-verification.md`

**Interfaces:**
- No new code interfaces — this task is a scripted manual pass confirming the whole Fase 1 flow works together in a browser, per the spec's Sección 5.

- [ ] **Step 1: Reset and reseed the database**

```bash
docker compose down -v && docker compose up -d db
npx prisma migrate deploy
npx prisma db seed
npm run dev
```

- [ ] **Step 2: Walk the portal → login → postulación → folio happy path**

In a browser:
1. Open `http://localhost:3000/` — confirm the removed sections ("Solicita aquí tu hora de atención", "Interés Ciudadano", "¿Dónde enviar la documentación?") are absent, and the ClaveÚnica button is the last interactive element before the footer.
2. Click "Ingresar con ClaveÚnica" → land on `/login`. Enter a RUT/name, click "Postulante".
3. Confirm redirect to `/postulacion`. Complete all 4 steps with valid data, uploading a small PDF/JPG for every document.
4. On submit, confirm redirect to `/seguimiento/<folio>` showing "Pendiente".
5. Reload the page — confirm the same state persists (proves DB-backed persistence, not in-memory state).

- [ ] **Step 3: Walk the cupos-agotados → lista de espera path**

1. Using `psql` or Prisma Studio (`npx prisma studio`), set a `CupoConsultorio` row's `cuposTotales` to `0` for a specific consultorio/date.
2. As a second postulante (new RUT), select that same consultorio/date in step 4.
3. Confirm the seguimiento page shows "En lista de espera — posición 1".

- [ ] **Step 4: Walk the rechazo path**

1. In Prisma Studio, manually set an existing `Postulacion.estado` to `RECHAZADO` and fill `motivoRechazo`.
2. Reload `/seguimiento/<folio>` for that record — confirm the motivo is shown.
(Note: the "¿quieres volver a postular?" UI branch belongs to Fase 2's encargado-driven rechazo flow triggering the postulante's next view — record this as a known follow-up for the Fase 2 plan, not a defect in Fase 1.)

- [ ] **Step 5: Confirm doble-postulación and folio-not-found guards**

1. While the postulante from Step 2 still has a `PENDIENTE` postulación, navigate to `/postulacion` again — confirm redirect straight to `/seguimiento/<folio>`.
2. Navigate to `/seguimiento/CAJB-2099-ZZZZZZ` (a folio that doesn't exist) — confirm a "folio no encontrado" state (Next.js `notFound()` page) instead of a crash.

- [ ] **Step 6: Run the full automated test suite**

```bash
npm test
```

Expected: all test files pass (regions, session, authService, applicationService, consultorioService, verificacionDocumento, wizard steps, Timeline, portal page, guard).

- [ ] **Step 7: Record the verification pass and commit**

Create `docs/superpowers/plans/2026-07-04-fase1-postulante-verification.md` summarizing which steps passed and any deviations found. Then:

```bash
git add -A
git commit -m "docs: record Fase 1 end-to-end verification pass"
```

---

## Self-Review Notes

- **Spec coverage:** portal público (Task 15), login simulado (Tasks 3-6), formulario 4 pasos (Tasks 11-13), selección de consultorio con cupos reales y lista de espera (Tasks 2, 8, 9, 13), seguimiento por folio (Task 14), errores/casos límite — carga inválida (Task 10/12), folio inexistente (Task 14 `notFound()`), doble postulación (Tasks 7, 16), sesión expirada (Task 16) — all covered. Fase 2/3 explicitly out of scope, per spec.
- **Type consistency:** `EstadoPostulacion` values (`PENDIENTE`/`ACEPTADO`/`RECHAZADO`) match across Prisma schema (Task 1), `applicationService` (Task 7), `Timeline` (Task 14), and `guard.ts` (Task 16). `Rol` (`POSTULANTE`/`ENCARGADO`) matches across schema, `SessionPayload` (Task 3), `authService` (Task 4), and route handlers (Task 5). Region strings match `REGIONES` (Task 2) everywhere they're referenced (Tasks 8, 9, 13, 15).
- **No placeholders:** every step above contains runnable code or exact commands; the only forward-looking note is the Fase 2 dependency flagged in Task 17 Step 4, which is explicitly out of this plan's scope per the spec.
