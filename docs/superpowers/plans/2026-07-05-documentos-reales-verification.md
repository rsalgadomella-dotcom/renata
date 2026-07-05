# Subida y almacenamiento real de documentos — Verificación end-to-end

**Fecha:** 2026-07-05
**Alcance:** Task 8 del plan `docs/superpowers/plans/2026-07-05-documentos-reales.md` —
verificación del flujo completo (subida multipart, persistencia de bytes en Postgres,
validación en el servidor, y descarga autorizada) contra la app corriendo y una base
Postgres real.

## Entorno

- Node 20.18.1 (`~/.local/bin`) y Postgres real en `localhost:5432` (base `caj_biobio`,
  creds `caj:caj`). Ver `running-capstone-local-env`.
- Los comandos de test/dev se corrieron con el sandbox de Bash desactivado (para permitir
  TCP a Postgres).

## Resultados por paso

| Paso | Descripción | Resultado |
|---|---|---|
| 1 | Suite completa (`npm test`) | **PASS** — 25 archivos / 96 tests |
| 1b | Typecheck (`npx tsc --noEmit`) | **PASS** — exit 0 |
| 2 | Baseline de datos | **PASS** — 128 consultorios |
| 3 | Recorrido real (subir + descargar + autz) | **PASS** (detalle abajo) |
| 4 | Seed limpio + servidor detenido | **PASS** — 128 consultorios, 0 documentos, puerto libre |

### Detalle del recorrido (Step 3, `curl` contra `next dev` real)

Postulante `12.345.678-5` sube una postulación con un PDF real vía `multipart/form-data`
(`-F payload=... -F archivo:SOLICITUD_PRACTICA=@solicitud.pdf`).

| Escenario | Resultado |
|---|---|
| `POST /api/postulaciones` (multipart, PDF válido) | `200`, folio `CAJB-2026-HLJPF7` creado, documento persistido |
| Descarga por el **postulante dueño** (`GET /api/documentos/:id`) | `200`, `Content-Type: application/pdf`, 28 bytes (coinciden con el PDF subido) |
| Descarga por el **ENCARGADO** (`22.222.222-2`) | `200` |
| Descarga por **otro postulante** (`11.111.111-1`) | `403` |
| Descarga **sin sesión** | `401` |

Los bytes se guardan en la columna `Documento.contenido` (BYTEA) y se sirven con su
`tipoMime`. La descarga solo la permite el encargado o el postulante dueño.

## Cambios respecto al plan (correcciones durante la ejecución)

1. **`instanceof File` entre realms:** en jsdom (tests) el `File` global difiere del que
   devuelve `req.formData()` (undici), por lo que `archivo instanceof File` daba `false` en
   los tests. La ruta se cambió para descartar `null`/`string` en vez de usar `instanceof`
   (más robusto en test y en producción).
2. **Tipado de `Uint8Array`:** TS reciente distingue `Uint8Array<ArrayBuffer>` de
   `Uint8Array<ArrayBufferLike>`; Prisma 6 y `BodyInit` exigen la primera. Se tiparon
   `DocumentoInput.contenido` y `ResultadoDescarga.documento.contenido` como
   `Uint8Array<ArrayBuffer>`.
3. **Seed y FK:** `prisma/seed.ts` no borraba `Documento` antes de `Postulacion`; con
   documentos reales presentes, el reseed fallaba por la llave foránea. Se agregó
   `prisma.documento.deleteMany()` como primer borrado.

## Conclusión

La subida y el almacenamiento real de documentos quedan verificados de punta a punta:
los archivos se guardan en Postgres, se validan en el servidor (formato/tamaño), y solo
el encargado o el postulante dueño pueden descargarlos (`401`/`403`/`404` en los demás
casos). Los documentos también se persisten por el camino de lista de espera. Subsistema
listo para integrar.
