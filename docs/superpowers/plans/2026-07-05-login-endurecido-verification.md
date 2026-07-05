# Login endurecido — Verificación end-to-end

**Fecha:** 2026-07-05
**Alcance:** Task 6 (última tarea) del plan
`docs/superpowers/plans/2026-07-05-login-endurecido.md` — verificación del flujo
completo de login endurecido (validación de RUT, rol decidido por el servidor,
expiración de sesión, whitelist de encargados) contra la app corriendo y una base
Postgres real.

## Entorno

- **Node 20.18.1** instalado en `~/.local` (esta máquina no lo tenía; se descargó
  el tarball oficial `darwin-arm64` y se enlazó en `~/.local/bin`, que ya está en
  el PATH).
- **PostgreSQL** real escuchando en `localhost:5432`, base `caj_biobio`, credenciales
  `caj:caj` (ya existente de una sesión previa; esquema aplicado, 128 consultorios).
- Se agregó `exclude: ['**/.worktrees/**']` a `vitest.config.ts` porque el worktree
  anidado `.worktrees/fase3-reportes` trae su propio `node_modules` (React
  duplicado) y rompía la resolución de hooks al ser descubierto por Vitest.

## Resultados por paso

| Paso | Descripción | Resultado |
|---|---|---|
| 1 | Suite completa (`npm test`) | **PASS** — 23 archivos / 84 tests (estable en 2 corridas) |
| 1b | Typecheck (`npx tsc --noEmit`) | **PASS** — sin errores |
| 2 | Baseline de datos | **PASS** — 128 consultorios |
| 3 | Recorrido de login contra la app corriendo | **PASS** (detalle abajo) |
| 4 | Seed intacto + servidor detenido | **PASS** — 128 consultorios, puerto 3000 libre |

### Detalle del recorrido (Step 3, `curl` contra `next dev` real)

| Escenario | Envío | Resultado |
|---|---|---|
| Encargado pre-registrado (RUT con puntos) | `POST /api/auth/login {"rut":"22.222.222-2","nombre":"x"}` | `200`, `rut` normalizado a `22222222-2`, `rol: ENCARGADO`, nombre del seed conservado |
| Intento de escalada de privilegios | `POST /api/auth/login {"rut":"12.345.678-5","nombre":"Ana","rol":"ENCARGADO"}` | `200` pero `rol: POSTULANTE` — el `rol` del cliente fue **ignorado** |
| RUT inválido (DV incorrecto) | `POST /api/auth/login {"rut":"10.000.000-1","nombre":"Ana"}` | `400` |
| Encargado abre el panel | `GET /encargado` y `GET /api/encargado/postulaciones` con cookie de encargado | `200` y `200` |
| Escalador (quedó POSTULANTE) intenta el panel | mismas rutas con su cookie | `401` (API) y `307`→`/login` (página) |

## Cambios de test respecto al plan

Durante la corrida completa aparecieron fallos intermitentes por **aislamiento
entre archivos**: `authService.test.ts` y `app/api/auth/login/route.test.ts`
hacían solo `prisma.usuario.deleteMany()` en `beforeEach`, lo que viola la llave
foránea `Postulante → Usuario` cuando otro archivo de test deja postulantes
residuales (el orden de archivos no es determinista). Se cambió el `beforeEach` de
ambos al borrado FK-seguro ya usado en el resto del repo
(`documento → postulacion → cupoConsultorio → postulante → usuario`), que **nunca
toca `Consultorio`**. Con eso, `npm test` pasa de forma estable (verificado en 2
corridas consecutivas).

## Conclusión

Los tres huecos originales quedaron cerrados y verificados contra la app real:

1. **El rol lo decide el servidor** — un cliente que manda `rol=ENCARGADO` con un
   RUT no autorizado queda como POSTULANTE y es rechazado en las rutas de encargado.
2. **El RUT se valida** (formato + módulo 11) y se normaliza a formato canónico, de
   modo que `22.222.222-2` con puntos hace match con el `22222222-2` del seed.
3. **La sesión expira del lado del servidor** (token firmado con `exp`, probado con
   tests de token vencido y de token legacy sin `exp`).

Login endurecido está verificado, completo y listo para integrar.
