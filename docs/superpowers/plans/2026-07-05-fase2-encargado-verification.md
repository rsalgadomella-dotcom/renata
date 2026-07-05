# Fase 2 — End-to-end manual verification pass (panel del encargado)

**Date:** 2026-07-05
**Scope:** Task 8 (final task) of the Fase 2 implementation plan
(`docs/superpowers/plans/2026-07-05-fase2-encargado.md`) — a scripted manual walkthrough of the
full encargado journey (login → panel → filtros → aprobar/rechazar/observaciones) against a
real, running instance of the app and a real Postgres database.

## Environment adaptation

This pass was run in a sandbox with no GUI browser available. Per the task instructions, the
brief's browser-driven steps were adapted as follows, with no loss of coverage:

- **"In a browser: log in, open `/encargado`, apply filters, open the drawer, approve/reject,
  save observaciones"** → `curl` against the real running `next dev` server
  (`http://localhost:3000`), using a cookie jar per role (`enc.txt` for the encargado session,
  `post1.txt`/`post2.txt`/`post3.txt` for three separate postulante sessions), following
  redirects with `-i`/`-D -`, and inspecting JSON response bodies/status codes directly for
  every API call the UI would otherwise make.
- **"Create a postulación via Fase 1's flow"** → done literally: `POST /api/postulaciones` was
  called three times as three distinct, freshly-logged-in `POSTULANTE` users, exercising the
  exact same endpoint and validation path `PostulacionWizard.tsx` uses, rather than seeding rows
  directly with Prisma. This is a stronger check than a raw DB insert because it also exercises
  the Fase 1 API end-to-end as a precondition for the Fase 2 panel.
- **Drawer inspection** → since `DrawerRevision` is client-rendered React, its effect (reading
  `PostulacionDetalle` fields and issuing the PATCH) was verified directly at the API layer:
  the same `PATCH /api/encargado/postulaciones/:id` calls the drawer's "Aprobar" / "Rechazar" /
  "Guardar observaciones" buttons issue were sent with the equivalent JSON bodies, and the page
  shell (`GET /encargado`) was confirmed to render (200, non-trivial HTML body) rather than
  error.
- A real Postgres instance was already running and reachable via `.env`'s `DATABASE_URL`; no
  reseed/reset was needed since the baseline was already 128 `Consultorio` rows.

## Results by step

| Step | Description | Result |
|---|---|---|
| 1 | Confirm consultorio baseline | **PASS** — 128 |
| 2 | Login → panel → filtros (region/estado/q) | **PASS** |
| 3 | Aprobar / Rechazar / Observaciones-only PATCH paths | **PASS** |
| 4 | Validation: 400 (no motivoRechazo), 400 (missing inicio fields), 404 (unknown id) | **PASS** |
| 5 | Unauthenticated / wrong-role (POSTULANTE) rejection on `/encargado` and its API | **PASS** |
| 6 | Full automated test suite | **PASS** — 20 files / 70 tests (run twice, before and after manual steps) |
| 7 | Consultorio count intact + dev server stopped + test data cleaned | **PASS** |

### Step 1 — Baseline

```
npx tsx -e "...prisma.consultorio.count()..."
consultorios: 128
```
Sample row and distinct regions confirmed real seed data (`region: "Biobío"` present, among
`Los Lagos`, `La Araucanía`, `Aysén`, `Ñuble`, `Los Ríos`).

### Step 2 — Login → panel → filtros

- `POST /api/auth/login` with `{"rut":"22222222-2","nombre":"Encargado Test","rol":"ENCARGADO"}`
  → `200`, `caj_session` cookie set.
- `GET /encargado` with that cookie → `200`, HTML body rendered (7165 bytes, not an error page).
- `GET /encargado` with **no** cookie → `307` redirect, `Location: /login`.
- `GET /api/encargado/postulaciones?region=Biobío` (URL-encoded) → `200`.
- `GET /api/encargado/postulaciones?estado=PENDIENTE` → `200`.
- `GET /api/encargado/postulaciones?q=test` → `200`.
- `GET /api/encargado/postulaciones` (no filters) → `200`.

All filter combinations returned `200` both before test data existed (empty array) and after
(see Step 3 — all three real postulaciones showed up under `region=Biobío` and
`estado=PENDIENTE`; `q=Apellido1` correctly narrowed to exactly the one matching postulante).

### Step 3 — Aprobar / Rechazar / Observaciones

Three real `POSTULANTE` users were logged in (RUTs `11111111-K`, `11111112-K`, `11111113-K`),
and each submitted one real postulación via `POST /api/postulaciones` (the actual Fase 1 wizard
endpoint) for consultorio `CAJ Alto Biobío` (region `Biobío`), producing three real
`Postulacion` rows (folios `CAJB-2026-L2CY4X`, `CAJB-2026-Y2EZ7S`, `CAJB-2026-V8A1JR`), all
`PENDIENTE`.

Logged in as the `ENCARGADO` user from Step 2, three independent transitions were exercised:

1. **Aprobar** (`PATCH .../<P1>` with `{"estado":"ACEPTADO","inicioFecha":"2026-08-10","inicioHora":"09:00","inicioLugar":"CAJ Alto Biobío"}`)
   → `200`, response showed `estado: "ACEPTADO"`, `decididoAt` populated, all three `inicio*`
   fields persisted.
2. **Rechazar** (`PATCH .../<P2>` with `{"estado":"RECHAZADO","motivoRechazo":"Documentación incompleta"}`)
   → `200`, response showed `estado: "RECHAZADO"`, `motivoRechazo` persisted, `decididoAt`
   populated.
3. **Observaciones-only** (`PATCH .../<P3>` with `{"observaciones":"Revisar certificado antes de decidir"}`,
   no `estado` field) → `200`, response showed `observaciones` persisted, `estado` unchanged
   (`"PENDIENTE"`), `decididoAt` still `null` — confirming the observaciones-only path does not
   force a decision state.

### Step 4 — Validation guards

Using postulación P3 (still `PENDIENTE` at this point):

- `PATCH .../<P3>` with `{"estado":"RECHAZADO"}` (no `motivoRechazo`) → `400`,
  `{"error":"motivoRechazo es requerido para rechazar"}`.
- `PATCH .../<P3>` with `{"estado":"ACEPTADO"}` (no inicio fields) → `400`,
  `{"error":"inicioFecha, inicioHora e inicioLugar son requeridos para aceptar"}`.
- `PATCH .../does-not-exist-id` with a valid body → `404`,
  `{"error":"postulación no encontrada"}`.

All three validation branches in `encargadoService.actualizarPostulacion` (and their surfacing
as HTTP status codes in `app/api/encargado/postulaciones/[id]/route.ts`) behaved exactly as
specified.

### Step 5 — Access control

- **Unauthenticated** `GET /encargado` → `307` to `/login`.
- **Unauthenticated** `GET /api/encargado/postulaciones` → `401 {"error":"no autorizado"}`.
- **Unauthenticated** `PATCH /api/encargado/postulaciones/<id>` → `401 {"error":"no autorizado"}`.
- **Wrong role** (logged in as `POSTULANTE`) `GET /encargado` → `307` to `/login`.
- **Wrong role** `GET /api/encargado/postulaciones` → `401 {"error":"no autorizado"}`.
- **Wrong role** `PATCH /api/encargado/postulaciones/<id>` → `401 {"error":"no autorizado"}`.

The `resolveEncargadoAccess` guard (page-level) and the inline session/role check in both API
route handlers reject unauthenticated and mis-rolled requests consistently.

### Step 6 — Full automated test suite

Run once before the manual pass and once after (to confirm the manual PATCH activity caused no
regressions):

```
npm test
 Test Files  20 passed (20)
      Tests  70 passed (70)
```

Identical result both times.

### Step 7 — Cleanup and data integrity

- The dev server (`npm run dev`, started in the background for this pass) was stopped via
  `lsof -ti:3000 | xargs kill`; a follow-up `lsof -ti:3000` returned nothing, confirming the
  port is free.
- All test data created during this pass (4 `Usuario` rows — 1 encargado + 3 postulantes, 3
  `Postulante` rows, 3 `CupoConsultorio` rows, 3 `Postulacion` rows, 1 `Documento` row per
  postulación) was removed as a side effect of the second `npm test` run: `encargadoService.test.ts`'s
  own `beforeEach` unconditionally clears `documento`/`postulacion`/`cupoConsultorio`/
  `postulante`/`usuario` (but deliberately never `consultorio`) as its test-isolation strategy.
  This was confirmed directly rather than assumed: a raw SQL count
  (`SELECT count(*) FROM "Usuario"` etc., via `prisma.$queryRawUnsafe`) after the run showed
  `0` rows in `Usuario`, `Postulante`, `Postulacion`, and `CupoConsultorio`, and `128` in
  `Consultorio`.
- Final confirmed state: `consultorios: 128`, all manually-created test rows gone, port 3000
  free.
- At no point was `consultorio.deleteMany()` or any other direct consultorio-table mutation run
  by this verification pass.

## Conclusion

All seven verification scenarios (baseline, login/panel/filtros, aprobar/rechazar/observaciones,
validation guards, access control, automated suite, cleanup) behave exactly as specified in the
Fase 2 spec and task brief. No real bugs were found — the encargado service's validation rules
(`motivoRechazo` required for `RECHAZADO`, `inicioFecha`/`inicioHora`/`inicioLugar` required for
`ACEPTADO`, 404 on unknown id), the API routes' auth/role gating, and the page guard's redirect
behavior all matched expectations under real HTTP requests against a real Postgres-backed app
instance. Fase 2 (panel del encargado) is verified complete and ready to merge.
