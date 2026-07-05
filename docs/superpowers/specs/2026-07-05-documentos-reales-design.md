# Subida y almacenamiento real de documentos

## Contexto

La plataforma CAJ Biobío (ver [Fase 1](2026-07-04-fase1-postulante-design.md),
[Fase 2](2026-07-05-fase2-encargado-design.md) y
[Login endurecido](2026-07-05-login-endurecido-design.md) para stack y convenciones)
hoy **no almacena los archivos** de los postulantes:

- El modelo `Documento` guarda `urlArchivo`, que en la práctica contiene solo el
  **nombre** del archivo (`PostulacionWizard` envía `urlArchivo: d.nombreArchivo`).
  El archivo real nunca se sube ni se persiste.
- La validación de formato (`lib/verificacionDocumento.ts`: PDF/JPG/PNG, ≤5 MB, no
  vacío) corre **solo en el navegador** (`StepDocumentos`), por lo que es trivial de
  eludir.
- Ni el encargado ni el postulante pueden **abrir** los documentos: el drawer del
  encargado muestra únicamente `tipo: mensaje`, y el seguimiento del postulante lista
  los documentos sin enlace.

Este es el **segundo subsistema** del objetivo "hacer la plataforma de verdad" (el
primero, login endurecido, ya está mergeado en `main`).

## Objetivo

Guardar el archivo real, validarlo en el servidor, y permitir que el **encargado** y
el **postulante dueño** lo abran/descarguen.

## Decisiones de diseño

- **Almacenamiento: en la base de datos.** Los bytes se guardan en una columna
  `Bytes` de `Documento`. Autocontenido y portable (funciona igual en cualquier
  máquina donde corra la BD), adecuado para archivos ≤5 MB y pocos usuarios. Sin
  carpetas ni almacenamiento externo.
- **Quién puede verlos: encargado + postulante dueño.** El encargado abre los
  documentos de cualquier postulación; el postulante solo los de sus propias
  postulaciones.
- **Subida: multipart/form-data** en el envío final de la postulación (un solo
  request, atómico), en lugar de base64 en JSON (evita inflar el cuerpo ~33 % con
  hasta 4 archivos de 5 MB).

## Alcance

- Persistir el contenido real de cada documento en Postgres.
- Validación autoritativa en el servidor (MIME real, tamaño ≤5 MB, no vacío).
- Ruta de descarga autenticada y autorizada por rol/propiedad.
- Enlaces "Ver" en el drawer del encargado y en el seguimiento del postulante.

### Fuera de alcance

- Fase 3 (dashboard de reportes).
- Almacenamiento en la nube (S3/Supabase), CDN, antivirus, thumbnails.
- Reemplazo de documentos después de enviada la postulación.
- OCR o validación de contenido (solo formato/tamaño).

## Modelo de datos

`Documento` — reemplazar `urlArchivo` por campos reales:

```
model Documento {
  id            String      @id @default(cuid())
  postulacion   Postulacion @relation(...)
  postulacionId String
  tipo          String
  nombreArchivo String      // nuevo
  tipoMime      String      // nuevo
  tamanioBytes  Int         // nuevo
  contenido     Bytes       // nuevo — bytes del archivo
  verificado    Boolean
  mensaje       String
}
```

Se elimina `urlArchivo`. Migración nueva; la tabla `Documento` no tiene filas semilla
y las de desarrollo se recrean con el seed, así que no hay pérdida de datos reales.

## Arquitectura

```
prisma/schema.prisma            → Documento: -urlArchivo, +contenido/nombreArchivo/tipoMime/tamanioBytes
lib/services/documentoService.ts → obtenerDocumentoAutorizado(id, session): valida rol/propiedad y devuelve bytes+meta
lib/services/applicationService.ts → crearPostulacion acepta documentos con {contenido, nombreArchivo, tipoMime, tamanioBytes}
app/api/postulaciones/route.ts   → lee req.formData(), valida cada archivo en el servidor, crea la postulación
app/api/documentos/[id]/route.ts → GET autenticado: ENCARGADO=cualquiera, POSTULANTE=solo suyos; responde bytes
components/postulacion/StepDocumentos.tsx → conserva el File real (misma UX de validación instantánea)
app/postulacion/PostulacionWizard.tsx     → arma FormData (payload JSON + archivos)
components/encargado/DrawerRevision.tsx    → enlace "Ver" por documento (incluye id)
app/seguimiento/[folio]/... + Timeline     → enlace "Ver" por documento (incluye id)
lib/services/encargadoService.ts + applicationService.obtenerPorFolio → incluir documento.id en lo devuelto
```

Principio ya establecido: la UI nunca importa `@prisma/client`; solo `lib/services/*`
y `lib/db/*`.

## Flujo de datos

**Subida:**
```
Wizard → FormData { payload: JSON(personales, academicos, cupo), doc_<tipo>: File }
  → POST /api/postulaciones (req.formData())
  → por cada archivo: verificarFormato(mime, size real); si falla → 400
  → crearPostulacion(...) crea postulación + documentos (con bytes) en 1 transacción
```

**Descarga:**
```
GET /api/documentos/:id  (cookie de sesión)
  sin sesión                         → 401
  ENCARGADO                          → devuelve bytes
  POSTULANTE dueño de la postulación → devuelve bytes
  POSTULANTE ajeno                   → 403
  id inexistente                     → 404
  respuesta: body = contenido, Content-Type = tipoMime, Content-Disposition inline con nombreArchivo
```

## Manejo de errores

- Archivo inválido en la subida (tipo/tamaño/vacío) → `400` con el detalle, sin crear
  la postulación (la validación ocurre antes de la transacción).
- Descarga: `401` sin sesión, `403` sin autorización, `404` si el documento no existe.

## Testing

TDD, Postgres real, sin mocks; **nunca borrar los 128 consultorios**; borrado
FK-seguro en `beforeEach` (documento → postulacion → cupoConsultorio → postulante →
usuario).

- `documentoService`: encargado autorizado; postulante dueño autorizado; postulante
  ajeno rechazado; id inexistente.
- `POST /api/postulaciones` (multipart): crea documentos con bytes correctos; rechaza
  archivo con MIME no permitido (400); rechaza archivo >5 MB (400).
- `GET /api/documentos/:id`: encargado 200; dueño 200; ajeno 403; sin sesión 401;
  inexistente 404; `Content-Type` correcto.
- Regresión: reescribir `postulaciones/route.test.ts` a multipart; actualizar los
  tests de seguimiento/drawer para el `id` en documentos; `npm test` completo verde.

## Impacto en lo existente

- `POST /api/postulaciones` cambia de JSON a multipart → su test se reescribe.
- Eliminar `urlArchivo` obliga a actualizar `PostulacionWizard` (deja de enviarlo) y
  los tipos de `applicationService`/`obtenerPorFolio`.
- `PostulacionDetalle.documentos` y el shape devuelto por `obtenerPorFolio` y la API
  del encargado ganan `id` (para construir el enlace de descarga).
