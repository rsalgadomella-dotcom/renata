# Fase 1 — End-to-end manual verification pass

**Date:** 2026-07-05
**Scope:** Task 17 of the Fase 1 implementation plan (`docs/superpowers/plans/2026-07-04-fase1-postulante.md`) — a scripted manual walkthrough of the full postulante journey against a real, running instance of the app and a real Postgres database, per the spec's Sección 5.

## Environment adaptation

This pass was run in a sandbox with no GUI browser and no Prisma Studio GUI available. Per
the task instructions, the brief's browser-driven and Prisma-Studio-driven steps were adapted
as follows, with no loss of coverage:

- **"In a browser"** → `curl` against the real running `next dev` server (`http://localhost:3000`),
  following redirects, inspecting cookies via a cookie jar, and reading response bodies/status
  codes directly.
- **"Using Prisma Studio to inspect/mutate rows"** → small one-off TypeScript scripts run with
  `npx tsx`, using the same `@prisma/client` and `DATABASE_URL` the app itself uses, to set
  `CupoConsultorio.cuposTotales = 0` and `Postulacion.estado = 'RECHAZADO'` directly. This is
  functionally identical to what a human would do by hand in Prisma Studio's row editor.
- **"docker compose down -v && ... up -d db"** → skipped; a real Postgres instance was already
  running and reachable via `.env`'s `DATABASE_URL` in this sandbox, so `npx prisma migrate
  deploy` and `npx prisma db seed` were run directly against it instead.

## Results by step

| Step | Description | Result |
|---|---|---|
| 1 | Reset and reseed DB | **PASS** — 128 consultorios confirmed after reseed |
| 2 | Portal → login → postulación → folio happy path | **PASS, with 1 real bug found** (see below) |
| 3 | Cupos-agotados → lista de espera | **PASS** |
| 4 | Rechazo path | **PASS** |
| 5 | Doble-postulación + folio-not-found guards | **PASS** |
| 6 | Full automated test suite | **PASS** — 14 files / 39 tests |

### Step 1 — Reset and reseed

`npx prisma migrate deploy` reported the schema already up to date (1 migration,
`20260704213438_init`). `npx prisma db seed` ran `prisma/seed.ts`, which deletes and
recreates `consultorio` from the 128-row `prisma/data/consultorios.json` fixture, plus 2 test
`usuario` rows. A row-count script confirmed:

```
{"consultorios":128,"cupos":0,"usuarios":2,"postulaciones":0}
```

### Step 2 — Portal → login → postulación → folio happy path

- Portal page (`GET /`) confirmed HTTP 200, confirmed the three removed sections ("Solicita
  aquí tu hora de atención", "Interés Ciudadano", "¿Dónde enviar la documentación?") are
  absent from the HTML, and confirmed the "Ingresar con ClaveÚnica" link is the last
  interactive element inside `<main>` before `<footer>`.
- Login (`POST /api/auth/login` with a RUT/nombre/rol POSTULANTE) returned HTTP 200 and set
  the `caj_session` HttpOnly cookie.
- `GET /postulacion` with that cookie rendered the wizard's step 1 ("Datos personales").
- **Real bug found:** submitting the final wizard step (`POST /api/postulaciones`, exactly the
  request `PostulacionWizard.tsx`'s `enviar()` sends) for a freshly logged-in postulante fails
  every time with `400 { "error": "faltan antecedentes de postulante" }`. Root cause: the
  login flow (`authService.loginSimulado`) only ever creates a `Usuario` row, never a
  `Postulante` row; and the wizard's Step 1/2 form data (`DatosPersonales`,
  `DatosAcademicos`) is collected in component state but never sent to any API — there is no
  code path anywhere in the app that creates a `Postulante` record. `app/api/postulaciones/route.ts`
  requires one to exist and 400s otherwise. This means the real happy path described in the
  spec is currently broken end-to-end for any real user, even though it is invisible to the
  automated test suite because `applicationService.test.ts`, `consultorioService.test.ts`,
  and `guard.test.ts` all create `Postulante` fixtures directly via Prisma as test setup,
  bypassing the login/wizard flow entirely.
  - Per the task's instructions to report rather than silently patch application code during
    verification, this was **not fixed** here. To continue exercising the remaining steps
    (which all sit downstream of a `Postulacion` existing), a `Postulante` row was created
    directly via script (the same Prisma-Studio-equivalent workaround used elsewhere in this
    pass) and the flow was re-run successfully from that point on.
  - **Suggested follow-up for a future task:** either (a) have the login route (or a new
    "complete profile" step) create a `Postulante` row, and have the wizard actually POST its
    Step 1/2 data to persist one before allowing Step 4's submission, or (b) have
    `POST /api/postulaciones` accept and persist the `DatosPersonales`/`DatosAcademicos`
    payload inline (creating the `Postulante` row as part of that same request) if no separate
    "save profile" step is intended for Fase 1.
- Once unblocked, `POST /api/postulaciones` returned HTTP 200 with a new `Postulacion`
  (`estado: "PENDIENTE"`, folio e.g. `CAJB-2026-4WP0V1`).
- `GET /seguimiento/<folio>` showed "Pendiente" and the folio. A second, independent `curl`
  call (fresh process) showed the same state — confirming DB-backed persistence rather than
  in-memory state.

### Step 3 — Cupos-agotados → lista de espera

Set an existing `CupoConsultorio` row's `cuposTotales` to `0` for a specific
consultorio/date via a direct Prisma script. A second postulante (new RUT) submitted a
postulación for that same consultorio/date; the response showed `enListaEspera: true,
posicion: 1`, and `/seguimiento/<folio>` rendered "En lista de espera — posición 1".

### Step 4 — Rechazo path

Set an existing `Postulacion.estado` to `RECHAZADO` with a `motivoRechazo` via a direct
Prisma script. Reloading `/seguimiento/<folio>` showed "Rechazado" and the motivo text
correctly. As called out in the original task brief, the "¿quieres volver a postular?" UI
branch belongs to Fase 2's encargado-driven rechazo flow and was correctly out of scope here —
recorded as a known follow-up for the Fase 2 plan, not a Fase 1 defect.

### Step 5 — Doble-postulación and folio-not-found guards

- A postulante with an active (`PENDIENTE`, waitlisted) postulación navigating to
  `/postulacion` again was redirected (HTTP 307) straight to `/seguimiento/<their folio>`,
  per `app/postulacion/guard.ts`.
- A fresh, direct `POST /api/postulaciones` attempt for that same postulante returned HTTP 409
  with `{"error":"El postulante ya tiene una postulación activa"}`, confirming the
  Serializable-transaction-guarded `DoublePostulationError` path at the API level, independent
  of the existing automated tests.
- `GET /seguimiento/CAJB-2099-ZZZZZZ` (a folio that doesn't exist) returned HTTP 404 and
  rendered Next.js's standard `notFound()` page ("This page could not be found"), with no
  server crash.

### Step 6 — Full automated test suite

```
npm test
 Test Files  14 passed (14)
      Tests  39 passed (39)
```

Covers regions, session, authService, applicationService, consultorioService,
verificacionDocumento, wizard steps, Timeline, portal page, and guard — matching the brief's
expected list exactly.

## Cleanup and data integrity

- The dev server started for this pass was stopped at the end.
- The test suite's own fixtures clear `usuario`/`postulante`/`cupoConsultorio`/
  `postulacion`/`documento` between runs by design, but never touch `consultorio` in bulk —
  confirmed by re-running the row-count check after `npm test`, which still showed 128
  consultorios. `prisma db seed` was re-run once more afterward to leave the database in the
  same clean, fully-seeded state it was in after Step 1.
- Final confirmed state: `{"consultorios":128,"cupos":0,"usuarios":2,"postulaciones":0}`.
- At no point was `consultorio.deleteMany()` (or any other consultorio-table mutation) run
  directly by this verification pass — the only consultorio writes were the seed script's own
  delete-and-reseed cycle, which always restores the full 128-row set from
  `prisma/data/consultorios.json`.

## Conclusion

Five of six verification scenarios (portal/login/persistence, waitlist, rechazo, doble-
postulación, folio-not-found) behave exactly as specified, and the full automated test suite
passes (14 files / 39 tests). One real, previously-undetected defect was found in the
happy-path wizard submission flow (missing `Postulante` record creation) — see Step 2 above
for root cause and suggested follow-up. This is flagged as a known issue for a follow-up fix
task rather than patched here, per this task's "verification only" scope.
