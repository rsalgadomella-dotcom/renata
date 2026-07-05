# Subida y almacenamiento real de documentos — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Guardar el archivo real de cada documento en Postgres, validarlo en el servidor, y permitir que el encargado y el postulante dueño lo abran/descarguen.

**Architecture:** Mismo patrón Next.js App Router + Prisma/Postgres + capa de servicios. Los bytes se guardan en una columna `Bytes` de `Documento`; la subida usa `multipart/form-data` en el envío de la postulación (validado en el servidor); la descarga es una ruta `GET /api/documentos/[id]` autenticada y autorizada por rol/propiedad.

**Tech Stack:** Next.js 14 (App Router), TypeScript strict, Prisma (Bytes ↔ Uint8Array en Prisma 6), PostgreSQL, Vitest + @testing-library/react. Sin dependencias nuevas.

## Global Constraints

- TypeScript strict mode.
- Ningún componente de UI importa `@prisma/client` directamente; solo `lib/services/*` y `lib/db/*`.
- Nunca borrar los 128 `Consultorio` reales en tests; `beforeEach` usa borrado FK-seguro
  (`documento → postulacion → cupoConsultorio → postulante → usuario`).
- Almacenamiento en la BD (columna `Bytes`), no en disco ni nube.
- Descarga: **ENCARGADO** ve cualquier documento; **POSTULANTE** solo los de sus propias postulaciones.
- Validación autoritativa en el servidor con `verificarFormato` (PDF/JPG/PNG, ≤5 MB, no vacío).
- Prisma 6: un campo `Bytes` se lee/escribe como `Uint8Array` (un `Buffer` también sirve, es subclase).

---

## File Structure

```
prisma/schema.prisma                       → Documento: -urlArchivo, +contenido/nombreArchivo/tipoMime/tamanioBytes (+ migración)
lib/services/applicationService.ts         → DocumentoInput type; crearPostulacion nuevo shape; obtenerPorFolio select docs (sin bytes)
lib/services/applicationService.test.ts    → actualizar shape de documentos + test de bytes persistidos
lib/services/consultorioService.ts         → unirseAListaEspera acepta documentos y los crea
lib/services/consultorioService.test.ts    → actualizar call de crearPostulacion + test de docs en lista de espera
lib/services/documentoService.ts           → NUEVO: obtenerDocumentoAutorizado(id, session)
lib/services/documentoService.test.ts      → NUEVO
app/api/documentos/[id]/route.ts           → NUEVO: GET descarga autenticada/autorizada
app/api/documentos/[id]/route.test.ts      → NUEVO
app/api/postulaciones/route.ts             → multipart + validación servidor; pasa documentos a ambos caminos
app/api/postulaciones/route.test.ts        → reescribir a multipart + assert bytes
lib/services/encargadoService.ts           → listarPostulaciones: select docs (id,tipo,verificado,mensaje) sin bytes
components/postulacion/StepDocumentos.tsx  → conservar el File real en DocumentoUI
app/postulacion/PostulacionWizard.tsx      → armar FormData (payload + archivos)
components/encargado/DrawerRevision.tsx    → enlace "Ver" por documento (usa id)
components/encargado/DrawerRevision.test.tsx → id + assert enlace "Ver"
app/seguimiento/[folio]/page.tsx           → sección de documentos con enlaces "Ver"
docs/superpowers/plans/2026-07-05-documentos-reales-verification.md → NUEVO (Task 8)
```

**Shared type (definido en Task 1, reusado en Tasks 2 y 5):**

```ts
export type DocumentoInput = {
  tipo: string
  nombreArchivo: string
  tipoMime: string
  tamanioBytes: number
  contenido: Uint8Array
  verificado: boolean
  mensaje: string
}
```

---

## Task 0: Esquema `Documento` + migración

**Files:**
- Modify: `prisma/schema.prisma`
- Create: migración generada por Prisma

**Interfaces:**
- Produces: la tabla `Documento` con `contenido Bytes`, `nombreArchivo String`, `tipoMime String`, `tamanioBytes Int`; sin `urlArchivo`. Consumido por todas las tareas siguientes.

- [ ] **Step 1: Editar `prisma/schema.prisma`**

Reemplazar el modelo `Documento` completo por:

```prisma
model Documento {
  id            String      @id @default(cuid())
  postulacion   Postulacion @relation(fields: [postulacionId], references: [id])
  postulacionId String
  tipo          String
  nombreArchivo String
  tipoMime      String
  tamanioBytes  Int
  contenido     Bytes
  verificado    Boolean
  mensaje       String
}
```

- [ ] **Step 2: Asegurar que `Documento` está vacío y generar la migración**

Agregar columnas `NOT NULL` a una tabla con filas falla; la tabla `Documento` no tiene datos semilla, pero por si quedaron filas de desarrollo, primero se limpian vía reseed y luego se migra:

```bash
npx prisma db seed
npx prisma migrate dev --name documento_contenido
```

Expected: la migración se crea y aplica sin error; imprime "Your database is now in sync with your schema". (Si `migrate dev` pregunta por pérdida de datos al eliminar `urlArchivo`, es aceptable — son datos de desarrollo.)

- [ ] **Step 3: Regenerar el cliente Prisma**

```bash
npx prisma generate
```

Expected: "Generated Prisma Client".

- [ ] **Step 4: Commit**

```bash
git add prisma/schema.prisma prisma/migrations
git commit -m "feat: store real file bytes on Documento (contenido/nombreArchivo/tipoMime/tamanioBytes)"
```

---

## Task 1: `applicationService` — nuevo shape de documento + obtenerPorFolio sin bytes

**Files:**
- Modify: `lib/services/applicationService.ts`
- Test: `lib/services/applicationService.test.ts`
- Modify (call site): `lib/services/consultorioService.test.ts:151`

**Interfaces:**
- Consumes: esquema de Task 0.
- Produces:
  - `export type DocumentoInput` (ver File Structure).
  - `crearPostulacion({ postulanteId, cupoId, documentos: DocumentoInput[] })` — crea la postulación + documentos con bytes.
  - `obtenerPorFolio(folio)` — incluye `documentos: { id, tipo, verificado, mensaje }[]` (SIN `contenido`).
  - `DocumentoInput` consumido por Task 2 (unirseAListaEspera) y Task 5 (route).

- [ ] **Step 1: Actualizar el test**

En `lib/services/applicationService.test.ts`, agregar el helper justo después de los imports (línea 9):

```ts
const docInput = () => ({
  tipo: 'SOLICITUD_PRACTICA',
  nombreArchivo: 'x.pdf',
  tipoMime: 'application/pdf',
  tamanioBytes: 3,
  contenido: new Uint8Array([1, 2, 3]),
  verificado: true,
  mensaje: 'ok',
})
```

Reemplazar cada `documentos: [{ tipo: 'SOLICITUD_PRACTICA', urlArchivo: '...', verificado: true, mensaje: 'ok' }]`
(hay 4 en este archivo, en los tests de creación/rechazo/incremento/cupo agotado) por `documentos: [docInput()]`.

Y agregar este test nuevo al final del `describe`, antes de cerrar:

```ts
  it('persiste el contenido real del documento', async () => {
    const { postulante, cupo } = await seedPostulanteConCupo()
    await crearPostulacion({ postulanteId: postulante.id, cupoId: cupo.id, documentos: [docInput()] })
    const doc = await prisma.documento.findFirstOrThrow({ where: { postulacion: { postulanteId: postulante.id } } })
    expect(doc.tipoMime).toBe('application/pdf')
    expect(doc.tamanioBytes).toBe(3)
    expect(Buffer.from(doc.contenido).toString('hex')).toBe('010203')
  })
```

- [ ] **Step 2: Actualizar la llamada en `consultorioService.test.ts`**

En `lib/services/consultorioService.test.ts` reemplazar (línea ~151):

```ts
      documentos: [{ tipo: 'SOLICITUD_PRACTICA', urlArchivo: 'x.pdf', verificado: true, mensaje: 'ok' }],
```

por:

```ts
      documentos: [
        { tipo: 'SOLICITUD_PRACTICA', nombreArchivo: 'x.pdf', tipoMime: 'application/pdf', tamanioBytes: 3, contenido: new Uint8Array([1, 2, 3]), verificado: true, mensaje: 'ok' },
      ],
```

- [ ] **Step 3: Correr los tests para ver que fallan**

Run: `npm test -- applicationService`
Expected: FAIL — `crearPostulacion` aún exige `urlArchivo` y el create con `contenido` no existe todavía; el nuevo test de bytes falla.

- [ ] **Step 4: Modificar `lib/services/applicationService.ts`**

Reemplazar el tipo `CrearPostulacionInput` y su documentos por el tipo compartido, y ajustar `obtenerPorFolio`. Cambios exactos:

Cambiar el bloque de tipos (líneas ~27-31) por:

```ts
export type DocumentoInput = {
  tipo: string
  nombreArchivo: string
  tipoMime: string
  tamanioBytes: number
  contenido: Uint8Array
  verificado: boolean
  mensaje: string
}

type CrearPostulacionInput = {
  postulanteId: string
  cupoId: string
  documentos: DocumentoInput[]
}
```

(El `documentos: { create: input.documentos }` dentro de la transacción no cambia: ahora cada objeto trae los campos reales de `Documento`.)

Cambiar `obtenerPorFolio` (líneas ~87-101) por:

```ts
export async function obtenerPorFolio(folio: string): Promise<
  | (Postulacion & {
      documentos: { id: string; tipo: string; verificado: boolean; mensaje: string }[]
      cupo: { fecha: Date; consultorio: { nombre: string; region: string; direccion: string } }
    })
  | null
> {
  return prisma.postulacion.findUnique({
    where: { folio },
    include: {
      documentos: { select: { id: true, tipo: true, verificado: true, mensaje: true } },
      cupo: { include: { consultorio: true } },
    },
  })
}
```

- [ ] **Step 5: Correr los tests para ver que pasan**

Run: `npm test -- applicationService`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add lib/services/applicationService.ts lib/services/applicationService.test.ts lib/services/consultorioService.test.ts
git commit -m "feat: crearPostulacion stores real doc bytes; obtenerPorFolio omits bytes"
```

---

## Task 2: `consultorioService` — documentos en la lista de espera

**Files:**
- Modify: `lib/services/consultorioService.ts`
- Test: `lib/services/consultorioService.test.ts`

**Interfaces:**
- Consumes: `DocumentoInput` (Task 1).
- Produces: `unirseAListaEspera(cupoId: string, postulanteId?: string, documentos?: DocumentoInput[]): Promise<{ posicion: number }>` — si recibe `documentos`, los crea junto con la postulación en espera. Consumido por Task 5.

- [ ] **Step 1: Escribir el test que falla**

Agregar este test dentro del `describe('consultorioService', ...)` en `lib/services/consultorioService.test.ts`:

```ts
  it('guarda los documentos al unirse a la lista de espera', async () => {
    const consultorio = await prisma.consultorio.create({
      data: { nombre: 'CAJ Espera', region: 'Biobío', comuna: 'Concepción', direccion: 'x', horario: 'x', contacto: 'x' },
    })
    consultorioIdsCreados.push(consultorio.id)
    const cupo = await obtenerOCrearCupo(consultorio.id, new Date('2026-09-10'), 0)
    await unirseAListaEspera(cupo.id, testPostulanteId, [
      { tipo: 'CEDULA', nombreArchivo: 'c.pdf', tipoMime: 'application/pdf', tamanioBytes: 2, contenido: new Uint8Array([9, 9]), verificado: true, mensaje: 'ok' },
    ])
    const doc = await prisma.documento.findFirstOrThrow({ where: { postulacion: { cupoId: cupo.id } } })
    expect(doc.tipo).toBe('CEDULA')
    expect(doc.tamanioBytes).toBe(2)
  })
```

- [ ] **Step 2: Correr el test para ver que falla**

Run: `npm test -- consultorioService`
Expected: FAIL — `unirseAListaEspera` ignora el 3er argumento y no crea documentos.

- [ ] **Step 3: Modificar `lib/services/consultorioService.ts`**

Agregar el import al inicio (junto a los otros imports de `./applicationService`):

```ts
import { generarFolio, DoublePostulationError, type DocumentoInput } from './applicationService'
```

(Reemplaza la línea de import existente `import { generarFolio, DoublePostulationError } from './applicationService'`.)

Cambiar la firma y el `create` de `unirseAListaEspera`:

```ts
export async function unirseAListaEspera(
  cupoId: string,
  postulanteId?: string,
  documentos?: DocumentoInput[],
): Promise<{ posicion: number }> {
  return prisma.$transaction(
    async (tx) => {
      if (postulanteId) {
        const activa = await tx.postulacion.findFirst({
          where: { postulanteId, estado: { in: ['PENDIENTE', 'ACEPTADO'] } },
        })
        if (activa) throw new DoublePostulationError()
      }

      const enEspera = await tx.postulacion.count({ where: { cupoId, enListaEspera: true } })
      const posicion = enEspera + 1

      if (postulanteId) {
        await tx.postulacion.create({
          data: {
            folio: generarFolio(),
            postulanteId,
            cupoId,
            enListaEspera: true,
            posicionEspera: posicion,
            ...(documentos ? { documentos: { create: documentos } } : {}),
          },
        })
      }

      return { posicion }
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  )
}
```

- [ ] **Step 4: Correr el test para ver que pasa**

Run: `npm test -- consultorioService`
Expected: PASS (incluye los tests previos).

- [ ] **Step 5: Commit**

```bash
git add lib/services/consultorioService.ts lib/services/consultorioService.test.ts
git commit -m "feat: persist documents on the waitlist path too"
```

---

## Task 3: `documentoService` — autorización de descarga

**Files:**
- Create: `lib/services/documentoService.ts`
- Test: `lib/services/documentoService.test.ts`

**Interfaces:**
- Consumes: `prisma`, `SessionPayload` (`lib/session.ts`).
- Produces:
  - `ResultadoDescarga = { ok: true; documento: { contenido: Uint8Array; tipoMime: string; nombreArchivo: string } } | { ok: false; status: 403 | 404 }`
  - `obtenerDocumentoAutorizado(id: string, session: SessionPayload): Promise<ResultadoDescarga>`
  - Consumido por Task 4.

- [ ] **Step 1: Escribir el test que falla**

Create `lib/services/documentoService.test.ts`:

```ts
import { describe, it, expect, beforeEach } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { obtenerDocumentoAutorizado } from './documentoService'

const consultorioIdsCreados: string[] = []

async function seedDocumento() {
  const usuario = await prisma.usuario.create({
    data: { rut: `rut-${Date.now()}-${Math.random()}`, nombre: 'Dueño', rol: 'POSTULANTE' },
  })
  const postulante = await prisma.postulante.create({
    data: {
      usuarioId: usuario.id, apellido: 'X', fechaNacimiento: new Date('2000-01-01'),
      domicilio: 'x', comuna: 'Concepción', telefono: '9', email: 'x@x.cl',
      universidad: 'U', sede: 'S', situacionAcademica: 'EGRESADO',
    },
  })
  const consultorio = await prisma.consultorio.create({
    data: { nombre: 'CAJ Doc', region: 'Biobío', comuna: 'Concepción', direccion: 'x', horario: 'x', contacto: 'x' },
  })
  consultorioIdsCreados.push(consultorio.id)
  const cupo = await prisma.cupoConsultorio.create({
    data: { consultorioId: consultorio.id, fecha: new Date('2026-08-01'), cuposTotales: 5 },
  })
  const postulacion = await prisma.postulacion.create({
    data: { folio: `CAJB-2026-${Math.random().toString(36).slice(2, 8).toUpperCase()}`, postulanteId: postulante.id, cupoId: cupo.id },
  })
  const documento = await prisma.documento.create({
    data: {
      postulacionId: postulacion.id, tipo: 'CEDULA', nombreArchivo: 'c.pdf',
      tipoMime: 'application/pdf', tamanioBytes: 3, contenido: new Uint8Array([1, 2, 3]),
      verificado: true, mensaje: 'ok',
    },
  })
  return { usuarioId: usuario.id, documentoId: documento.id }
}

describe('documentoService', () => {
  beforeEach(async () => {
    await prisma.documento.deleteMany()
    await prisma.postulacion.deleteMany()
    await prisma.cupoConsultorio.deleteMany()
    await prisma.postulante.deleteMany()
    await prisma.usuario.deleteMany()
  })

  it('permite al ENCARGADO descargar cualquier documento', async () => {
    const { documentoId } = await seedDocumento()
    const r = await obtenerDocumentoAutorizado(documentoId, { usuarioId: 'otro', rol: 'ENCARGADO', exp: Date.now() + 1000 })
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.documento.tipoMime).toBe('application/pdf')
  })

  it('permite al POSTULANTE dueño descargar su documento', async () => {
    const { usuarioId, documentoId } = await seedDocumento()
    const r = await obtenerDocumentoAutorizado(documentoId, { usuarioId, rol: 'POSTULANTE', exp: Date.now() + 1000 })
    expect(r.ok).toBe(true)
  })

  it('rechaza (403) a un POSTULANTE que no es dueño', async () => {
    const { documentoId } = await seedDocumento()
    const r = await obtenerDocumentoAutorizado(documentoId, { usuarioId: 'ajeno', rol: 'POSTULANTE', exp: Date.now() + 1000 })
    expect(r).toEqual({ ok: false, status: 403 })
  })

  it('devuelve 404 para un id inexistente', async () => {
    const r = await obtenerDocumentoAutorizado('no-existe', { usuarioId: 'x', rol: 'ENCARGADO', exp: Date.now() + 1000 })
    expect(r).toEqual({ ok: false, status: 404 })
  })
})
```

- [ ] **Step 2: Correr el test para ver que falla**

Run: `npm test -- documentoService`
Expected: FAIL — `Cannot find module './documentoService'`.

- [ ] **Step 3: Implementar `lib/services/documentoService.ts`**

```ts
import { prisma } from '@/lib/db/prisma'
import type { SessionPayload } from '@/lib/session'

export type ResultadoDescarga =
  | { ok: true; documento: { contenido: Uint8Array; tipoMime: string; nombreArchivo: string } }
  | { ok: false; status: 403 | 404 }

export async function obtenerDocumentoAutorizado(
  id: string,
  session: SessionPayload,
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
```

- [ ] **Step 4: Correr el test para ver que pasa**

Run: `npm test -- documentoService`
Expected: PASS (4 casos).

- [ ] **Step 5: Commit**

```bash
git add lib/services/documentoService.ts lib/services/documentoService.test.ts
git commit -m "feat: add documentoService with role/owner download authorization"
```

---

## Task 4: `GET /api/documentos/[id]` — descarga

**Files:**
- Create: `app/api/documentos/[id]/route.ts`
- Test: `app/api/documentos/[id]/route.test.ts`

**Interfaces:**
- Consumes: `readSessionToken`, `createSessionToken` (test), `obtenerDocumentoAutorizado` (Task 3).
- Produces: `GET /api/documentos/:id` → `401` sin sesión, `403`/`404` según autz, `200` con los bytes y `Content-Type`.

- [ ] **Step 1: Escribir el test que falla**

Create `app/api/documentos/[id]/route.test.ts`:

```ts
import { describe, it, expect, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { prisma } from '@/lib/db/prisma'
import { createSessionToken } from '@/lib/session'
import { GET } from './route'

const consultorioIdsCreados: string[] = []

async function seedDocumento() {
  const usuario = await prisma.usuario.create({
    data: { rut: `rut-${Date.now()}-${Math.random()}`, nombre: 'Dueño', rol: 'POSTULANTE' },
  })
  const postulante = await prisma.postulante.create({
    data: {
      usuarioId: usuario.id, apellido: 'X', fechaNacimiento: new Date('2000-01-01'),
      domicilio: 'x', comuna: 'Concepción', telefono: '9', email: 'x@x.cl',
      universidad: 'U', sede: 'S', situacionAcademica: 'EGRESADO',
    },
  })
  const consultorio = await prisma.consultorio.create({
    data: { nombre: 'CAJ Doc', region: 'Biobío', comuna: 'Concepción', direccion: 'x', horario: 'x', contacto: 'x' },
  })
  consultorioIdsCreados.push(consultorio.id)
  const cupo = await prisma.cupoConsultorio.create({
    data: { consultorioId: consultorio.id, fecha: new Date('2026-08-01'), cuposTotales: 5 },
  })
  const postulacion = await prisma.postulacion.create({
    data: { folio: `CAJB-2026-${Math.random().toString(36).slice(2, 8).toUpperCase()}`, postulanteId: postulante.id, cupoId: cupo.id },
  })
  const documento = await prisma.documento.create({
    data: {
      postulacionId: postulacion.id, tipo: 'CEDULA', nombreArchivo: 'c.pdf',
      tipoMime: 'application/pdf', tamanioBytes: 3, contenido: new Uint8Array([1, 2, 3]),
      verificado: true, mensaje: 'ok',
    },
  })
  return { usuarioId: usuario.id, documentoId: documento.id }
}

function req(token?: string) {
  return new NextRequest('http://localhost/api/documentos/x', {
    headers: token ? { cookie: `caj_session=${token}` } : {},
  })
}

describe('GET /api/documentos/[id]', () => {
  beforeEach(async () => {
    await prisma.documento.deleteMany()
    await prisma.postulacion.deleteMany()
    await prisma.cupoConsultorio.deleteMany()
    await prisma.postulante.deleteMany()
    await prisma.usuario.deleteMany()
  })

  it('401 sin sesión', async () => {
    const { documentoId } = await seedDocumento()
    const res = await GET(req(), { params: { id: documentoId } })
    expect(res.status).toBe(401)
  })

  it('200 y Content-Type para el ENCARGADO', async () => {
    const { documentoId } = await seedDocumento()
    const token = createSessionToken({ usuarioId: 'enc', rol: 'ENCARGADO' })
    const res = await GET(req(token), { params: { id: documentoId } })
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('application/pdf')
  })

  it('200 para el POSTULANTE dueño', async () => {
    const { usuarioId, documentoId } = await seedDocumento()
    const token = createSessionToken({ usuarioId, rol: 'POSTULANTE' })
    const res = await GET(req(token), { params: { id: documentoId } })
    expect(res.status).toBe(200)
  })

  it('403 para un POSTULANTE ajeno', async () => {
    const { documentoId } = await seedDocumento()
    const token = createSessionToken({ usuarioId: 'ajeno', rol: 'POSTULANTE' })
    const res = await GET(req(token), { params: { id: documentoId } })
    expect(res.status).toBe(403)
  })

  it('404 para id inexistente', async () => {
    const token = createSessionToken({ usuarioId: 'enc', rol: 'ENCARGADO' })
    const res = await GET(req(token), { params: { id: 'no-existe' } })
    expect(res.status).toBe(404)
  })
})
```

- [ ] **Step 2: Correr el test para ver que falla**

Run: `npm test -- api/documentos`
Expected: FAIL — módulo `./route` no existe.

- [ ] **Step 3: Implementar `app/api/documentos/[id]/route.ts`**

```ts
import { NextRequest, NextResponse } from 'next/server'
import { readSessionToken } from '@/lib/session'
import { obtenerDocumentoAutorizado } from '@/lib/services/documentoService'

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const token = req.cookies.get('caj_session')?.value
  const session = token ? readSessionToken(token) : null
  if (!session) return NextResponse.json({ error: 'no autenticado' }, { status: 401 })

  const resultado = await obtenerDocumentoAutorizado(params.id, session)
  if (!resultado.ok) {
    const error = resultado.status === 404 ? 'documento no encontrado' : 'no autorizado'
    return NextResponse.json({ error }, { status: resultado.status })
  }

  const { contenido, tipoMime, nombreArchivo } = resultado.documento
  return new NextResponse(contenido, {
    headers: {
      'Content-Type': tipoMime,
      'Content-Disposition': `inline; filename="${nombreArchivo}"`,
    },
  })
}
```

- [ ] **Step 4: Correr el test para ver que pasa**

Run: `npm test -- api/documentos`
Expected: PASS (5 casos).

- [ ] **Step 5: Commit**

```bash
git add app/api/documentos
git commit -m "feat: add authenticated document download route"
```

---

## Task 5: `POST /api/postulaciones` — subida multipart + validación en el servidor

**Files:**
- Modify: `app/api/postulaciones/route.ts`
- Test: `app/api/postulaciones/route.test.ts`

**Interfaces:**
- Consumes: `verificarFormato` (`lib/verificacionDocumento.ts`), `DocumentoInput` (Task 1), `crearPostulacion`, `unirseAListaEspera` (con documentos).
- Produces: `POST /api/postulaciones` que lee `multipart/form-data` (`payload` JSON + `archivo:<tipo>` por archivo), valida cada archivo y persiste los documentos con bytes por ambos caminos (disponible y lista de espera).

- [ ] **Step 1: Reescribir el test a multipart**

Replace the entire `app/api/postulaciones/route.test.ts` with:

```ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'
import { prisma } from '@/lib/db/prisma'
import { createSessionToken } from '@/lib/session'
import { POST } from './route'

const consultorioIdsCreados: string[] = []

async function seedConsultorioConCupo() {
  const consultorio = await prisma.consultorio.create({
    data: { nombre: 'CAJ Test Route', region: 'Biobío', comuna: 'Concepción', direccion: 'Freire 123', horario: 'L-V', contacto: 'test@cajbiobio.cl' },
  })
  consultorioIdsCreados.push(consultorio.id)
  return consultorio
}

function buildForm(consultorioId: string, files: { tipo: string; file: File }[]) {
  const form = new FormData()
  form.append(
    'payload',
    JSON.stringify({
      consultorioId,
      fecha: '2026-08-01',
      cuposTotales: 5,
      personales: { apellido: 'Nueva', fechaNacimiento: '2000-01-01', domicilio: 'Calle 1', comuna: 'Concepción', telefono: '912345678', email: 'ana@example.com' },
      academicos: { universidad: 'UDD', sede: 'Concepción', situacionAcademica: 'EGRESADO', anioEgreso: '2025' },
      documentos: files.map((f) => ({ tipo: f.tipo })),
    }),
  )
  for (const f of files) form.append(`archivo:${f.tipo}`, f.file, f.file.name)
  return form
}

function buildRequest(token: string, form: FormData) {
  return new NextRequest('http://localhost/api/postulaciones', {
    method: 'POST',
    headers: { cookie: `caj_session=${token}` },
    body: form,
  })
}

describe('POST /api/postulaciones (multipart)', () => {
  beforeEach(async () => {
    await prisma.documento.deleteMany()
    await prisma.postulacion.deleteMany()
    await prisma.cupoConsultorio.deleteMany()
    await prisma.postulante.deleteMany()
    await prisma.usuario.deleteMany()
  })

  afterEach(async () => {
    if (consultorioIdsCreados.length > 0) {
      const cupoIds = (await prisma.cupoConsultorio.findMany({ where: { consultorioId: { in: consultorioIdsCreados } }, select: { id: true } })).map((c) => c.id)
      await prisma.documento.deleteMany({ where: { postulacion: { cupoId: { in: cupoIds } } } })
      await prisma.postulacion.deleteMany({ where: { cupoId: { in: cupoIds } } })
      await prisma.cupoConsultorio.deleteMany({ where: { consultorioId: { in: consultorioIdsCreados } } })
      await prisma.consultorio.deleteMany({ where: { id: { in: consultorioIdsCreados } } })
      consultorioIdsCreados.length = 0
    }
  })

  it('crea la postulación y persiste los bytes del documento', async () => {
    const usuario = await prisma.usuario.create({ data: { rut: `rut-${Date.now()}-${Math.random()}`, nombre: 'Ana', rol: 'POSTULANTE' } })
    const consultorio = await seedConsultorioConCupo()
    const token = createSessionToken({ usuarioId: usuario.id, rol: 'POSTULANTE' })
    const file = new File([new Uint8Array([1, 2, 3])], 'solicitud.pdf', { type: 'application/pdf' })

    const res = await POST(buildRequest(token, buildForm(consultorio.id, [{ tipo: 'SOLICITUD_PRACTICA', file }])))
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.postulacion.folio).toMatch(/^CAJB-/)

    const doc = await prisma.documento.findFirstOrThrow({ where: { postulacion: { postulanteId: (await prisma.postulante.findFirstOrThrow({ where: { usuarioId: usuario.id } })).id } } })
    expect(doc.tipoMime).toBe('application/pdf')
    expect(doc.tamanioBytes).toBe(3)
    expect(Buffer.from(doc.contenido).toString('hex')).toBe('010203')
  })

  it('rechaza un archivo con formato no permitido (400)', async () => {
    const usuario = await prisma.usuario.create({ data: { rut: `rut-${Date.now()}-${Math.random()}`, nombre: 'Ana', rol: 'POSTULANTE' } })
    const consultorio = await seedConsultorioConCupo()
    const token = createSessionToken({ usuarioId: usuario.id, rol: 'POSTULANTE' })
    const file = new File([new Uint8Array([1, 2, 3])], 'malo.txt', { type: 'text/plain' })

    const res = await POST(buildRequest(token, buildForm(consultorio.id, [{ tipo: 'SOLICITUD_PRACTICA', file }])))
    expect(res.status).toBe(400)
    expect(await prisma.postulacion.count()).toBe(0)
  })

  it('rechaza un archivo mayor a 5 MB (400)', async () => {
    const usuario = await prisma.usuario.create({ data: { rut: `rut-${Date.now()}-${Math.random()}`, nombre: 'Ana', rol: 'POSTULANTE' } })
    const consultorio = await seedConsultorioConCupo()
    const token = createSessionToken({ usuarioId: usuario.id, rol: 'POSTULANTE' })
    const grande = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'grande.pdf', { type: 'application/pdf' })

    const res = await POST(buildRequest(token, buildForm(consultorio.id, [{ tipo: 'SOLICITUD_PRACTICA', file: grande }])))
    expect(res.status).toBe(400)
  })
})
```

- [ ] **Step 2: Correr el test para ver que falla**

Run: `npm test -- api/postulaciones`
Expected: FAIL — la ruta actual espera JSON (`req.json()`), no multipart.

- [ ] **Step 3: Reescribir `app/api/postulaciones/route.ts`**

Replace the entire file with:

```ts
import { NextRequest, NextResponse } from 'next/server'
import { readSessionToken } from '@/lib/session'
import { prisma } from '@/lib/db/prisma'
import { obtenerOCrearCupo, verificarDisponibilidad, unirseAListaEspera } from '@/lib/services/consultorioService'
import { crearPostulacion, DoublePostulationError, CupoAgotadoError, type DocumentoInput } from '@/lib/services/applicationService'
import { verificarFormato } from '@/lib/verificacionDocumento'

export async function POST(req: NextRequest) {
  const token = req.cookies.get('caj_session')?.value
  const session = token ? readSessionToken(token) : null
  if (!session || session.rol !== 'POSTULANTE') {
    return NextResponse.json({ error: 'no autenticado' }, { status: 401 })
  }

  const form = await req.formData()
  const payloadRaw = form.get('payload')
  if (typeof payloadRaw !== 'string') {
    return NextResponse.json({ error: 'payload requerido' }, { status: 400 })
  }
  const { consultorioId, fecha, cuposTotales, personales, academicos, documentos: documentosMeta } = JSON.parse(payloadRaw) as {
    consultorioId: string
    fecha: string
    cuposTotales: number
    personales: { apellido: string; fechaNacimiento: string; domicilio: string; comuna: string; telefono: string; email: string }
    academicos: { universidad: string; sede: string; situacionAcademica: string; anioEgreso: string }
    documentos: { tipo: string }[]
  }

  const documentos: DocumentoInput[] = []
  for (const meta of documentosMeta) {
    const archivo = form.get(`archivo:${meta.tipo}`)
    if (!(archivo instanceof File)) {
      return NextResponse.json({ error: `Falta el archivo para ${meta.tipo}` }, { status: 400 })
    }
    const verif = verificarFormato({ nombreArchivo: archivo.name, tamanioBytes: archivo.size, tipoMime: archivo.type })
    if (!verif.verificado) {
      return NextResponse.json({ error: `${meta.tipo}: ${verif.mensaje}` }, { status: 400 })
    }
    documentos.push({
      tipo: meta.tipo,
      nombreArchivo: archivo.name,
      tipoMime: archivo.type,
      tamanioBytes: archivo.size,
      contenido: new Uint8Array(await archivo.arrayBuffer()),
      verificado: true,
      mensaje: verif.mensaje,
    })
  }

  const postulanteData = {
    apellido: personales.apellido,
    fechaNacimiento: new Date(personales.fechaNacimiento),
    domicilio: personales.domicilio,
    comuna: personales.comuna,
    telefono: personales.telefono,
    email: personales.email,
    universidad: academicos.universidad,
    sede: academicos.sede,
    situacionAcademica: academicos.situacionAcademica,
    anioEgreso: academicos.anioEgreso ? parseInt(academicos.anioEgreso, 10) : null,
  }

  const postulante = await prisma.postulante.upsert({
    where: { usuarioId: session.usuarioId },
    update: postulanteData,
    create: { usuarioId: session.usuarioId, ...postulanteData },
  })

  const cupo = await obtenerOCrearCupo(consultorioId, new Date(fecha), cuposTotales)
  const disponibilidad = await verificarDisponibilidad(cupo.id)

  async function unirseAListaEsperaYResponder() {
    const { posicion } = await unirseAListaEspera(cupo.id, postulante.id, documentos)
    const postulacion = await prisma.postulacion.findFirstOrThrow({
      where: { cupoId: cupo.id, postulanteId: postulante.id, posicionEspera: posicion },
      orderBy: { createdAt: 'desc' },
    })
    return NextResponse.json({ postulacion, enListaEspera: true, posicion })
  }

  try {
    if (disponibilidad.disponible) {
      try {
        const postulacion = await crearPostulacion({ postulanteId: postulante.id, cupoId: cupo.id, documentos })
        return NextResponse.json({ postulacion, enListaEspera: false })
      } catch (err) {
        if (err instanceof CupoAgotadoError) {
          return await unirseAListaEsperaYResponder()
        }
        throw err
      }
    }
    return await unirseAListaEsperaYResponder()
  } catch (err) {
    if (err instanceof DoublePostulationError) {
      return NextResponse.json({ error: err.message }, { status: 409 })
    }
    throw err
  }
}
```

- [ ] **Step 4: Correr el test para ver que pasa**

Run: `npm test -- api/postulaciones`
Expected: PASS (3 casos).

- [ ] **Step 5: Commit**

```bash
git add app/api/postulaciones/route.ts app/api/postulaciones/route.test.ts
git commit -m "feat: multipart upload with server-side validation in postulaciones route"
```

---

## Task 6: `encargadoService` — no enviar los bytes en la lista

**Files:**
- Modify: `lib/services/encargadoService.ts`
- Test: `lib/services/encargadoService.test.ts` (ya cubre; sin cambios de aserción)

**Interfaces:**
- Produces: `listarPostulaciones` devuelve `documentos: { id, tipo, verificado, mensaje }[]` (sin `contenido`), para no enviar megabytes al panel. `id` se usa en el enlace "Ver" del drawer (Task 7).

- [ ] **Step 1: Modificar `lib/services/encargadoService.ts`**

En `listarPostulaciones`, cambiar el `include` (línea ~29-33):

```ts
    include: {
      postulante: { include: { usuario: true } },
      cupo: { include: { consultorio: true } },
      documentos: { select: { id: true, tipo: true, verificado: true, mensaje: true } },
    },
```

- [ ] **Step 2: Correr los tests para ver que siguen verdes**

Run: `npm test -- encargadoService`
Expected: PASS — el test `includes postulante, cupo.consultorio, and documentos` sigue válido (documentos vacío `[]`), y ahora el shape no arrastra bytes.

- [ ] **Step 3: Commit**

```bash
git add lib/services/encargadoService.ts
git commit -m "feat: list postulaciones without shipping document bytes"
```

---

## Task 7: UI — subir el archivo real y ofrecer "Ver"

**Files:**
- Modify: `components/postulacion/StepDocumentos.tsx`
- Modify: `app/postulacion/PostulacionWizard.tsx`
- Modify: `components/encargado/DrawerRevision.tsx`
- Test: `components/encargado/DrawerRevision.test.tsx`
- Modify: `app/seguimiento/[folio]/page.tsx`

**Interfaces:**
- Consumes: `POST /api/postulaciones` multipart (Task 5), `GET /api/documentos/:id` (Task 4), `obtenerPorFolio` con `id` (Task 1).
- Produces: el wizard envía archivos reales; el drawer y el seguimiento muestran enlaces "Ver".

- [ ] **Step 1: `StepDocumentos.tsx` — conservar el File real**

En `components/postulacion/StepDocumentos.tsx`, agregar `file: File` al tipo `DocumentoUI`:

```ts
export type DocumentoUI = {
  tipo: string
  nombreArchivo: string
  tamanioBytes: number
  tipoMime: string
  verificado: boolean
  mensaje: string
  file: File
}
```

Y en `handleFile`, incluir el `file` en el objeto que se agrega (dentro del `siguiente.push({...})`):

```ts
    siguiente.push({
      tipo,
      nombreArchivo: file.name,
      tamanioBytes: file.size,
      tipoMime: file.type,
      verificado: resultado.verificado,
      mensaje: resultado.mensaje,
      file,
    })
```

- [ ] **Step 2: `PostulacionWizard.tsx` — enviar FormData**

Reemplazar la función `enviar()` (líneas ~23-65) por:

```ts
  async function enviar() {
    setErrorEnvio(null)
    const form = new FormData()
    form.append(
      'payload',
      JSON.stringify({
        consultorioId: consultorio.consultorioId,
        fecha: consultorio.fecha,
        cuposTotales: 5,
        personales: {
          apellido: personales.apellido,
          fechaNacimiento: personales.fechaNacimiento,
          domicilio: personales.domicilio,
          comuna: personales.comuna,
          telefono: personales.telefono,
          email: personales.email,
        },
        academicos: {
          universidad: academicos.universidad,
          sede: academicos.sede,
          situacionAcademica: academicos.situacionAcademica,
          anioEgreso: academicos.anioEgreso,
        },
        documentos: documentos.map((d) => ({ tipo: d.tipo })),
      }),
    )
    for (const d of documentos) form.append(`archivo:${d.tipo}`, d.file, d.nombreArchivo)

    const res = await fetch('/api/postulaciones', { method: 'POST', body: form })
    if (!res.ok) {
      const data = await res.json()
      setErrorEnvio(data.error ?? 'No se pudo enviar la postulación.')
      return
    }
    const data = await res.json()
    router.push(`/seguimiento/${data.postulacion.folio}`)
  }
```

- [ ] **Step 3: `DrawerRevision.test.tsx` — id + enlace "Ver"**

En `components/encargado/DrawerRevision.test.tsx`, cambiar el documento del fixture (línea ~15) para incluir `id`:

```ts
  documentos: [{ id: 'doc1', tipo: 'CEDULA', verificado: true, mensaje: 'Verificación asistida de formato aprobada.' }],
```

Y agregar al test `shows postulante info and documento status`:

```ts
    const verLink = screen.getByRole('link', { name: /ver/i })
    expect(verLink).toHaveAttribute('href', '/api/documentos/doc1')
```

- [ ] **Step 4: Correr el test de drawer para ver que falla**

Run: `npm test -- DrawerRevision`
Expected: FAIL — todavía no hay enlace "Ver" ni `id` en el tipo.

- [ ] **Step 5: `DrawerRevision.tsx` — enlace "Ver"**

En `components/encargado/DrawerRevision.tsx`, cambiar el tipo `documentos` (línea ~21):

```ts
  documentos: { id: string; tipo: string; verificado: boolean; mensaje: string }[]
```

Y la lista de documentos (líneas ~64-70):

```tsx
      <ul className="mb-4">
        {postulacion.documentos.map((d) => (
          <li key={d.id} className={d.verificado ? 'text-green-700' : 'text-red-600'}>
            {d.tipo}: {d.mensaje}{' '}
            <a
              href={`/api/documentos/${d.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="underline text-caj-blue"
            >
              Ver
            </a>
          </li>
        ))}
      </ul>
```

- [ ] **Step 6: Correr el test de drawer para ver que pasa**

Run: `npm test -- DrawerRevision`
Expected: PASS.

- [ ] **Step 7: `seguimiento/[folio]/page.tsx` — sección de documentos**

En `app/seguimiento/[folio]/page.tsx`, agregar dentro del `<main>`, después del `<Timeline .../>` (antes de cerrar `</main>`):

```tsx
      {postulacion.documentos?.length > 0 && (
        <section className="mt-8">
          <h2 className="font-serif text-lg text-caj-navy mb-2">Documentos</h2>
          <ul className="font-sans text-sm space-y-1">
            {postulacion.documentos.map((d: { id: string; tipo: string }) => (
              <li key={d.id}>
                {d.tipo} —{' '}
                <a
                  href={`/api/documentos/${d.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline text-caj-blue"
                >
                  Ver
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
```

- [ ] **Step 8: Correr la suite de componentes (sin regresiones)**

Run: `npm test -- StepDocumentos DrawerRevision`
Expected: PASS (StepDocumentos sigue verde: sus aserciones usan `objectContaining`).

- [ ] **Step 9: Commit**

```bash
git add components/postulacion/StepDocumentos.tsx app/postulacion/PostulacionWizard.tsx components/encargado/DrawerRevision.tsx components/encargado/DrawerRevision.test.tsx app/seguimiento/[folio]/page.tsx
git commit -m "feat: upload real files from wizard, add Ver links in drawer and seguimiento"
```

---

## Task 8: Verificación end-to-end

**Files:**
- Create: `docs/superpowers/plans/2026-07-05-documentos-reales-verification.md`

- [ ] **Step 1: Suite completa + typecheck**

```bash
npm test
npx tsc --noEmit
```

Expected: todos los archivos verdes (incluye los nuevos de `documentoService`, `api/documentos`, y `api/postulaciones` multipart); `tsc` sin errores.

- [ ] **Step 2: Reseed y baseline**

```bash
npx prisma db seed
npx tsx -e "import { prisma } from './lib/db/prisma'; prisma.consultorio.count().then(c => { console.log('consultorios:', c); process.exit(0) })"
```

Expected: `128`.

- [ ] **Step 3: Recorrido real (subir + descargar + autz) contra la app**

```bash
npm run dev &
BASE=http://localhost:3000
# Postulante nuevo
curl -s -c /tmp/pos.txt -X POST $BASE/api/auth/login -H 'Content-Type: application/json' -d '{"rut":"12.345.678-5","nombre":"Ana"}'
# Subir postulación con un PDF real (multipart)
printf '%%PDF-1.4 test' > /tmp/solicitud.pdf
FOLIO=$(curl -s -b /tmp/pos.txt -X POST $BASE/api/postulaciones \
  -F 'payload={"consultorioId":"<ID_REAL>","fecha":"2026-08-01","cuposTotales":5,"personales":{"apellido":"Soto","fechaNacimiento":"2000-01-01","domicilio":"x","comuna":"Concepción","telefono":"9","email":"a@a.cl"},"academicos":{"universidad":"UDD","sede":"Concepción","situacionAcademica":"EGRESADO","anioEgreso":"2025"},"documentos":[{"tipo":"SOLICITUD_PRACTICA"}]}' \
  -F 'archivo:SOLICITUD_PRACTICA=@/tmp/solicitud.pdf;type=application/pdf' | node -e 'process.stdin.on("data",d=>console.log(JSON.parse(d).postulacion.folio))')
echo "folio: $FOLIO"
```

(Reemplazar `<ID_REAL>` con un `Consultorio.id` real: obtenerlo con
`npx tsx -e "import {prisma} from './lib/db/prisma'; prisma.consultorio.findFirst().then(c=>{console.log(c.id);process.exit(0)})"`.)

Luego confirmar, usando el `id` del documento (consultarlo por Prisma o vía el seguimiento):
- Encargado (`22.222.222-2`) descarga el documento → `200`, `Content-Type: application/pdf`.
- El postulante dueño descarga → `200`.
- Otro postulante (login con otro RUT válido) → `403`.
- Sin sesión → `401`.

Registrar los códigos observados.

- [ ] **Step 4: Detener el servidor, reseed limpio, confirmar 128**

```bash
lsof -ti:3000 | xargs kill
npx prisma db seed
npx tsx -e "import { prisma } from './lib/db/prisma'; prisma.consultorio.count().then(c => { console.log('consultorios:', c); process.exit(0) })"
```

Expected: `128`; puerto libre.

- [ ] **Step 5: Registrar y commit**

Escribir `docs/superpowers/plans/2026-07-05-documentos-reales-verification.md` (entorno, resultados por paso, conclusión), luego:

```bash
git add -A
git commit -m "docs: record documentos reales end-to-end verification pass"
```

---

## Self-Review Notes

- **Cobertura de la spec:**
  - Persistir bytes en la BD → Task 0 (schema) + Task 1 (crearPostulacion) + Task 2 (lista de espera).
  - Validación autoritativa en el servidor → Task 5 (`verificarFormato` con mime/size reales).
  - Descarga autenticada + autorizada por rol/dueño → Task 3 (`documentoService`) + Task 4 (ruta).
  - Enlaces "Ver" (encargado + postulante) → Task 7 (drawer + seguimiento).
  - No enviar bytes al listar → Task 6 (`encargadoService` select) + Task 1 (`obtenerPorFolio` select).
  - No borrar los 128 consultorios → todos los tests usan borrado FK-seguro sin tocar `Consultorio`.
- **Sin placeholders:** cada paso trae código o comandos ejecutables (el único `<ID_REAL>` de Task 8 lleva el comando exacto para obtenerlo).
- **Consistencia de tipos:** `DocumentoInput` se define una vez (Task 1) y se consume idéntico en Tasks 2 y 5; `ResultadoDescarga` se define en Task 3 y se consume en Task 4; el shape `documentos: { id, tipo, verificado, mensaje }` es el mismo en `obtenerPorFolio` (Task 1), `listarPostulaciones` (Task 6) y `DrawerRevision` (Task 7). Prisma `Bytes` ↔ `Uint8Array` usado consistentemente.
- **Orden/compilación:** vitest usa esbuild (sin type-check), así que los estados intermedios corren aunque `tsc` no esté 100% verde hasta el final; `tsc --noEmit` se valida en Task 8.
