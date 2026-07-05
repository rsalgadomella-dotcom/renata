# Fase 3 — Dashboard de reportes

## Contexto

Tercera y última fase planeada de la plataforma CAJ Biobío (ver [Fase 1](2026-07-04-fase1-postulante-design.md)
y [Fase 2](2026-07-05-fase2-encargado-design.md) para contexto completo, stack y
convenciones ya establecidas). Fase 1 (portal, login, postulación, seguimiento) y
Fase 2 (panel del encargado: filtros, drawer, aprobar/rechazar/observaciones) ya están
mergeadas en `main`.

Fase 3 agrega el dashboard de reportes/KPIs mencionado en el resumen del proyecto:
"Panel de reportes y visualización de datos (KPIs, volumen, pendientes, aprobaciones)".

## Alcance

- Mismo rol `ENCARGADO` (reutiliza `resolveEncargadoAccess` de Fase 2, sin duplicar
  lógica de guard).
- Todos los números salen del mismo dataset real en Postgres (`Postulacion`,
  `Postulante`, `Consultorio`, `CupoConsultorio`) — nunca se mezcla con la cifra
  institucional "+2.000/año" del portal público, que es solo contexto de marketing y
  nunca debe aparecer como métrica operativa aquí (regla ya establecida en Fase 1).
- Fuera de alcance: exportar reportes a PDF/Excel, filtros de fecha personalizados,
  comparativas históricas entre períodos.

## KPIs y visualizaciones

1. **Tarjetas de KPI** — total de postulaciones, pendientes, aceptadas, rechazadas, en
   lista de espera, tasa de aprobación (aceptadas / (aceptadas + rechazadas), 0% si no
   hay decisiones aún).
2. **Volumen por región** (gráfico de barras) — las 6 regiones siempre explícitas, en
   el orden fijo ya establecido (Biobío, Ñuble, La Araucanía, Los Ríos, Los Lagos,
   Aysén), con 0 para cualquier región sin postulaciones (nunca omitir una).
3. **Volumen por mes** (gráfico de barras) — agrupado por mes de `Postulacion.createdAt`.

## Arquitectura

```
lib/services/reportesService.ts
  - obtenerKPIs(): Promise<KPIs>
  - obtenerVolumenPorRegion(): Promise<{ region: string; total: number }[]>  // siempre 6 entradas
  - obtenerVolumenPorMes(): Promise<{ mes: string; total: number }[]>

app/api/reportes/route.ts        → GET, un solo endpoint que devuelve los 3 juntos
app/reportes/page.tsx             → server component, reutiliza resolveEncargadoAccess
app/reportes/ReportesDashboard.tsx → client component, fetch + Recharts

Nueva dependencia: recharts
```

Principio de diseño: la UI nunca llama a Prisma directamente, solo a
`reportesService` a través de la API route — mismo patrón que Fase 1 y 2.

## Manejo de errores

- Sin postulaciones aún: KPIs en 0, tasa de aprobación 0%, las 6 regiones igual
  aparecen con volumen 0 (no una pantalla vacía sin las regiones).
- Encargado sin sesión válida → mismo guard, redirige a `/login`.
- Postulante intentando acceder → guard rechaza (rol incorrecto).

## Testing

Mismo enfoque de Fases 1 y 2: Postgres real, sin mocks, TDD, nunca borrar los 128
consultorios reales en tests.

## Fuera de alcance de esta fase

- Exportar reportes.
- Filtros de fecha personalizados o comparativas históricas.
- Nuevo rol distinto de ENCARGADO.
