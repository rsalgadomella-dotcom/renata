# Fase 3 — Dashboard de reportes — Verificación end-to-end

**Fecha:** 2026-07-05
**Alcance:** Task 3 del plan `docs/superpowers/plans/2026-07-05-fase3-reportes.md` —
verificación del dashboard de KPIs/reportes contra la app corriendo y Postgres real.

## Entorno

- Node 20.18.1 (`~/.local/bin`) + Postgres real en `localhost:5432` (base `caj_biobio`).
- Dependencia nueva: `recharts` 3.9.2.
- Comandos de test/dev con el sandbox de Bash desactivado (TCP a Postgres).

## Resultados por paso

| Paso | Descripción | Resultado |
|---|---|---|
| 1 | Suite completa (`npm test`) | **PASS** — 27 archivos / 102 tests |
| 1b | Typecheck (`npx tsc --noEmit`) | **PASS** — exit 0 |
| 2 | Baseline de datos | **PASS** — 128 consultorios |
| 3 | Recorrido real (API + acceso) | **PASS** (detalle abajo) |
| 4 | Seed limpio + servidor detenido | **PASS** — 128 consultorios, puerto libre |

### Detalle del recorrido (Step 3)

Se crearon 3 postulaciones reales (2 en Biobío, 1 en Aysén; una ACEPTADA, una RECHAZADA,
una PENDIENTE) y se consultó `GET /api/reportes` como encargado (`22.222.222-2`):

```
kpis: {"total":3,"pendientes":1,"aceptadas":1,"rechazadas":1,"enListaEspera":0,"tasaAprobacion":50}
regiones (6): Biobío=2, Ñuble=0, La Araucanía=0, Los Ríos=0, Los Lagos=0, Aysén=1
meses: [{"mes":"2026-07","total":3}]
```

Los números coinciden exactamente con los datos sembrados: tasa de aprobación 50 %
(1 aceptada / 2 decididas), las 6 regiones siempre presentes (incluidas las de total 0),
y el volumen por mes agrupado por `createdAt`.

Control de acceso:

| Escenario | Resultado |
|---|---|
| `GET /api/reportes` sin sesión | `401` |
| `GET /reportes` como ENCARGADO | `200` |
| `GET /reportes` sin sesión | `307` → `/login` |

## Cambios respecto al plan (correcciones durante la ejecución)

- **Recharts en jsdom:** el `ResizeObserver` mock del plan no bastaba con Recharts 3
  (el `ResponsiveContainer` medía 0×0 y no renderizaba las etiquetas de eje). El mock en
  `vitest.setup.ts` se mejoró para reportar un tamaño fijo (800×300) al `observe()`, con lo
  que los gráficos y sus etiquetas de región renderizan en los tests.

## Conclusión

El dashboard de reportes queda verificado: KPIs correctos, volumen por región con las 6
regiones siempre presentes, volumen por mes, y acceso restringido al rol ENCARGADO. Fase 3
completa. Con esto, las tres fases planificadas del proyecto están implementadas.
