# Fase 2 — Panel del encargado

## Contexto

Segunda fase de la plataforma CAJ Biobío (ver [Fase 1](2026-07-04-fase1-postulante-design.md)
para el contexto completo del proyecto, stack y convenciones). Fase 1 ya entrega: portal
público, login simulado, postulación de 4 pasos, selección de consultorio con cupos, y
seguimiento por folio — todo mergeado en `main`.

Fase 2 agrega el panel interno para que el rol `ENCARGADO` (ya existente desde Fase 1,
sin uso hasta ahora) revise, apruebe o rechace postulaciones, y deje observaciones
internas — reemplazando el proceso manual actual (revisión visual + Excel) descrito en
el resumen del proyecto.

## Alcance

- El encargado ve **todas** las postulaciones de las 6 regiones (sin partición regional
  por ahora — un solo rol, sin modelo de permisos por región/consultorio).
- Fuera de alcance: reportes/KPIs (Fase 3), notificaciones reales por correo,
  integración real con CAJ.

## Modelo de datos

Una sola migración, sin tocar nada más del schema de Fase 1:

```prisma
model Postulacion {
  // ...campos existentes de Fase 1 sin cambios...
  observaciones String?
}
```

## Arquitectura

```
lib/services/encargadoService.ts
  - listarPostulaciones(filtros: { region?, consultorioId?, estado?, q? }): Promise<Postulacion[]>
  - actualizarPostulacion(id, cambios: { estado?, motivoRechazo?, inicioFecha?, inicioHora?, inicioLugar?, observaciones? }): Promise<Postulacion>
    - valida: estado=RECHAZADO requiere motivoRechazo; estado=ACEPTADO requiere inicioFecha+inicioHora+inicioLugar

app/api/encargado/postulaciones/route.ts        → GET (lista + filtros, query params)
app/api/encargado/postulaciones/[id]/route.ts    → PATCH (aprobar/rechazar/observaciones, un solo endpoint)

app/encargado/guard.ts    → mismo patrón que app/postulacion/guard.ts, pero exige rol ENCARGADO
app/encargado/page.tsx    → server component, aplica el guard, redirige a /login si falla
app/encargado/EncargadoPanel.tsx → client component con la tabla, filtros y drawer
```

Principio de diseño: la UI nunca llama a Prisma directamente, solo a
`encargadoService` — mismo patrón de Fase 1.

**GET /api/encargado/postulaciones** — query params `region`, `consultorioId`, `estado`,
`q` (busca por nombre/apellido del postulante o folio, case-insensitive). Devuelve la
lista con `postulante`, `cupo.consultorio`, `documentos` incluidos (para mostrar en el
drawer sin un segundo fetch).

**PATCH /api/encargado/postulaciones/[id]** — body parcial: cualquier combinación de
`estado`, `motivoRechazo`, `inicioFecha`/`inicioHora`/`inicioLugar`, `observaciones`.
Rechaza con 400 si `estado=RECHAZADO` sin `motivoRechazo`, o `estado=ACEPTADO` sin los 3
campos de inicio. `observaciones` se puede guardar sola, sin cambiar `estado`.

## UI

`/encargado`:
1. **Filtros** — región (las 6 siempre explícitas), consultorio (dependiente de la
   región elegida, mismo patrón de fetch que `StepConsultorio`), estado
   (Pendiente/Aceptado/Rechazado/En lista de espera), buscador de texto.
2. **Tabla** — folio, nombre del postulante, consultorio, fecha, estado. Clic en fila
   abre el drawer.
3. **Drawer de revisión** — datos personales/académicos del postulante, lista de
   documentos con su resultado de verificación asistida (de Fase 1), y 3 acciones:
   - **Aprobar** — inputs de fecha/hora/lugar de inicio de práctica, botón que hace
     PATCH con `estado: 'ACEPTADO'`.
   - **Rechazar** — input de motivo, PATCH con `estado: 'RECHAZADO'`.
   - **Guardar observaciones** — textarea + botón, PATCH solo con `observaciones`
     (no cambia el estado).

Estos componentes son formularios autocontenidos (no reciben `value`/`onChange` de un
padre como los wizard steps de Fase 1) — no necesitan el patrón `localValue` de esa
fase; manejan su propio estado local con `useState` normal.

## Manejo de errores

- Postulación no encontrada (`id` inválido en el PATCH) → 404.
- Combinación de campos inválida (`RECHAZADO` sin motivo, `ACEPTADO` sin datos de
  inicio) → 400 con mensaje claro.
- Encargado sin sesión válida → guard redirige a `/login`, igual que `/postulacion`.
- Postulante sin sesión intentando entrar a `/encargado` → guard rechaza (rol
  incorrecto), redirige a `/login`.

## Testing

Mismo enfoque de Fase 1: Postgres real (sin mocks), TDD por tarea, nunca borrar los 128
consultorios reales en `beforeEach`/`afterEach` de ningún test nuevo.

## Fuera de alcance de esta fase

- Reportes/KPIs (Fase 3).
- Notificación real por correo al aprobar/rechazar.
- Permisos por región/consultorio para el encargado.
