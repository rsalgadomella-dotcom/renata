# Fase 1 — Portal público, login simulado, postulación y seguimiento (postulante)

## Contexto

Plataforma web para la Corporación de Asistencia Judicial del Biobío (CAJ Biobío),
capstone UDD 2026, para centralizar la postulación a práctica profesional de Derecho
(actualmente manual: correo + Excel), cubriendo 6 regiones (Biobío, Ñuble, La Araucanía,
Los Ríos, Los Lagos, Aysén) y su red de consultorios jurídicos.

El proyecto se divide en 3 fases independientes, cada una con su propio spec y plan:

- **Fase 1 (este documento)**: portal público, login simulado, formulario de postulación,
  selección de consultorio con cupos, seguimiento por folio.
- **Fase 2**: panel del encargado (filtros, revisión, aprobar/rechazar).
- **Fase 3**: dashboard de reportes (KPIs, Recharts).

No existe hoy acceso real a infraestructura de CAJ (sin ClaveÚnica real, sin backend/BD
real, sin dominio). La app se construye **production-ready** — routing real, capa de
servicios bien definida — pero con auth y datos simulados, diseñada para que conectar
los sistemas reales de CAJ más adelante no requiera rediseño, solo reemplazar la
implementación de los services.

No hay prototipo previo reutilizable (`PrototipoCAJB.jsx` no se encontró) — se construye
desde cero, guiándose por capturas del prototipo anterior y por los documentos de flujo
del proyecto.

## Stack

- **Next.js (App Router) + TypeScript + Tailwind CSS**
- **Prisma + Postgres** (Neon vía integración de Vercel)
- Deploy: **Vercel**
- Paleta institucional: navy/azul marino, azul medio, blanco, dorado. Tipografía Georgia
  (serif) para títulos/institucional, Arial (sans-serif) para UI funcional.

## Arquitectura de rutas

```
/app
  /                          → portal público (landing, sin auth)
  /login                     → ClaveÚnica simulada + selección de rol
  /postulacion                → formulario 4 pasos (protegido, rol postulante)
  /seguimiento/[folio]         → línea de tiempo de estado (público, solo con folio)
  /api
    /auth/...                 → login/logout simulado (cookie de sesión httpOnly)
    /postulaciones/...         → crear postulación, leer estado por folio
    /consultorios/...          → listado real + cupos disponibles por fecha
  /lib
    /services                 → authService, applicationService, consultorioService
    /db                       → cliente Prisma
/prisma
  schema.prisma
  seed.ts                     → 128 consultorios reales + usuarios de prueba
```

**Principio de diseño:** los componentes de UI nunca llaman a Prisma directamente, solo
a los `services` en `/lib/services`. Esto es lo que permite reemplazar cada pieza
simulada por su integración real (ClaveÚnica, backend de CAJ) sin tocar pantallas.

**Autenticación simulada:** login con selector "postulante"/"encargado" que genera una
sesión real vía cookie httpOnly + registro en la tabla `Usuario` — no es un `useState` en
memoria. El postulante puede cerrar el navegador y su folio sigue disponible.

## Portal público (`/`)

Basado en las capturas del prototipo anterior, con estos cambios respecto al original:

1. **Header** — solo branding (Corporación de Asistencia Judicial Biobío · Ministerio de
   Justicia). Sin botón de login.
2. **Hero** — badge "Información oficial · Región del Biobío" + título "Portal de
   Postulación de Prácticas de Derecho" + subtítulo. Sin botones de acción.
3. Sección "Solicita aquí tu hora de atención" → **eliminada**.
4. Sección "Interés Ciudadano" (Contáctanos, OIRS, Emergencias VIF, Unidad de Migrantes,
   COSOC) → **eliminada completa**.
5. **Guía de Práctica Profesional** — se mantiene, con estas tarjetas:
   - Información relevante
   - Documentos de postulación
   - ~~¿Dónde enviar la documentación?~~ → **eliminada**
   - ¿En qué lugares puedo realizar mi práctica?
   - Preguntas frecuentes
6. **¿Cómo funciona?** (pasos 01–04) — se mantiene igual.
7. **CTA final de ingreso** — único botón **"Ingresar con ClaveÚnica"** (sin "Crear
   cuenta"), ubicado después de todo el contenido, antes del footer. Lleva a `/login`.
8. **Footer** — se mantiene (Contacto, Enlaces institucionales).

## Modelo de datos (Prisma)

```prisma
model Usuario {
  id         String   @id @default(cuid())
  rut        String   @unique   // simula identidad ClaveÚnica
  nombre     String
  rol        Rol
  postulante Postulante?
}

enum Rol { POSTULANTE ENCARGADO }

model Postulante {
  id                 String   @id @default(cuid())
  usuario            Usuario  @relation(fields: [usuarioId], references: [id])
  usuarioId          String   @unique
  apellido           String
  fechaNacimiento    DateTime
  domicilio          String
  comuna             String
  telefono           String
  email              String
  universidad        String
  sede               String
  situacionAcademica String   // "EGRESADO" | "LICENCIADO"
  anioEgreso         Int?
  postulaciones      Postulacion[]
}

model Consultorio {
  id       String   @id @default(cuid())
  nombre   String            // ej. "CAJ Concepción Civil", "Consultorio Jurídico Móvil Castro"
  region   String            // una de las 6 regiones, siempre listadas explícitamente en UI
  comuna   String
  direccion String
  horario  String
  contacto String
  cupos    CupoConsultorio[]
}

model CupoConsultorio {
  id             String   @id @default(cuid())
  consultorio    Consultorio @relation(fields: [consultorioId], references: [id])
  consultorioId  String
  fecha          DateTime
  cuposTotales   Int
  cuposOcupados  Int
  postulaciones  Postulacion[]
}

model Postulacion {
  id             String   @id @default(cuid())
  folio          String   @unique
  postulante     Postulante @relation(fields: [postulanteId], references: [id])
  postulanteId   String
  cupo           CupoConsultorio @relation(fields: [cupoId], references: [id])
  cupoId         String
  estado         EstadoPostulacion
  enListaEspera  Boolean  @default(false)
  motivoRechazo  String?
  documentos     Documento[]
  createdAt      DateTime @default(now())
  decididoAt     DateTime?
  inicioFecha    DateTime?
  inicioHora     String?
  inicioLugar    String?
}

enum EstadoPostulacion { PENDIENTE ACEPTADO RECHAZADO }

model Documento {
  id            String   @id @default(cuid())
  postulacion   Postulacion @relation(fields: [postulacionId], references: [id])
  postulacionId String
  tipo          String   // "SOLICITUD_PRACTICA" | "CERTIFICADO_EGRESO" | "CEDULA" | "FOTOGRAFIA"
  urlArchivo    String
  verificado    Boolean  @default(false) // verificación asistida de formato, no legal
}
```

**Seed de datos real:** `Consultorio` se puebla con las **128 unidades reales** de CAJ
Biobío extraídas de la planilla institucional ("Unidades | Corporación de Asistencia
Judicial Biobío.xlsx"): las 124 unidades de tipo **CAJ** más las 4 unidades
**"Consultorio Jurídico Móvil"** (Castro, Cañete/Contulmo-Tirúa, Osorno, Quinchao). Se
excluyen explícitamente las otras 65 unidades de la planilla que corresponden a
programas especializados (NAD, ODL, PAM, CAVI, Direcciones Regionales, Centro de
Mediación, Programa Mi Abogado, Unidad Móvil general), ya que no son consultorios de
práctica profesional general.

Cada consultorio trae nombre, dirección, horario y contacto reales de la planilla.
Mapeo por región (derivado de la comuna de cada dirección, ya validado):

| Región | N° consultorios |
|---|---|
| Biobío | 36 |
| Ñuble | 21 |
| La Araucanía | 33 |
| Los Ríos | 12 |
| Los Lagos | 21 |
| Aysén | 5 |
| **Total** | **128** |

Solo `CupoConsultorio` (cupos por fecha) es un dataset simulado — CAJ no ha entregado
esa disponibilidad real; queda como placeholder consistente con la nota de "datos aún
por validar con CAJ" del resumen del proyecto.

## Flujo de postulación (postulante)

**Paso 0 — Portal → Login → Rol:** desde el CTA final del portal, el usuario entra a
`/login`, simula ClaveÚnica (RUT ficticio), y el sistema resuelve el rol
(`postulante`/`encargado`) según el `Usuario` sembrado o creado en ese momento.

**Formulario de postulación — 4 pasos** (`/postulacion`):

1. **Datos personales** — nombre, apellido, RUT (prellenado desde ClaveÚnica simulada),
   fecha de nacimiento, domicilio, comuna, teléfono, email.
2. **Antecedentes académicos** — universidad, sede, situación académica
   (egresado/licenciado), año de egreso.
3. **Documentos** — solicitud de práctica, certificado de egreso, cédula, fotografía.
   Cada archivo pasa por "verificación asistida de formato" simulada (valida
   tipo/tamaño, marca `verificado: true/false` con mensaje) — **nunca** un veredicto
   legal definitivo; la validación final siempre es humana (Fase 2).
4. **Selección de consultorio jurídico de preferencia** — el postulante elige región (las
   6 siempre listadas explícitamente) → consultorio dentro de esa región (de los 128
   reales) → fecha deseada:
   - Si hay cupo libre en `CupoConsultorio` para esa fecha/consultorio → **"Postulación
     inmediata"**, sigue a confirmación.
   - Si no hay cupo → se ofrece **"Ver cupos disponibles en la fecha solicitada"** (otro
     consultorio/fecha con cupo) o **"Quedar en lista de espera"** para ese
     consultorio/fecha (se asigna posición en cola).

**Al enviar:** se genera un `folio` único, la `Postulacion` queda en estado `PENDIENTE`.
El postulante consulta su estado luego en `/seguimiento/[folio]` sin necesitar sesión
activa.

**Seguimiento por folio** (`/seguimiento/[folio]`) — línea de tiempo con 3 estados:

- **Pendiente** → en revisión.
- **Aceptado** → muestra día/hora de inicio de práctica y lugar de presentación (fin del
  flujo).
- **Rechazado** → muestra motivo del rechazo y pregunta si quiere volver a postular (si
  acepta, vuelve al paso de selección de consultorio; si no, fin).

## Manejo de errores y casos límite

- **Carga de documentos**: archivo que no cumple formato/tamaño se rechaza en el cliente
  con mensaje claro antes de enviarlo.
- **Consultorio sin cupos y sin lista de espera disponible** (caso extremo, cupos totales
  en 0 por error de dato): mensaje de "no disponible", se sugiere otro consultorio.
- **Folio inexistente** en `/seguimiento/[folio]`: página de "folio no encontrado", sin
  distinguir si es error de tipeo o folio ajeno (no se debe poder enumerar folios de
  otras personas).
- **Sesión simulada expirada**: si el postulante vuelve a `/postulacion` sin sesión, se
  redirige a `/login`, conservando el rol que tenía.
- **Doble postulación**: si un postulante ya tiene una `Postulacion` en estado
  `PENDIENTE` o `ACEPTADO`, no se le permite iniciar una nueva — se le redirige a su
  seguimiento.

## Verificación de la Fase 1

- Seed de datos corriendo correctamente (128 consultorios reales + usuarios de prueba
  para ambos roles).
- Flujo manual completo en navegador: login simulado → postulación de 4 pasos → folio
  generado → recarga de página → `/seguimiento/[folio]` muestra el estado correcto.
- Caso de cupos agotados → lista de espera → posición asignada.
- Caso de rechazo → "¿quieres volver a postular?" → vuelve a selección de consultorio.
- Chequeo visual del portal público: secciones eliminadas ya no aparecen, CTA de
  ClaveÚnica solo al final, las 6 regiones siempre listadas en el selector.

## Fuera de alcance de esta fase

- Panel del encargado (Fase 2).
- Dashboard de reportes/KPIs (Fase 3).
- Integración real con ClaveÚnica, backend/BD real de CAJ, envío real de correos.
- Costos, unidad piloto, y referencias normativas exactas — quedan como placeholders
  explícitos hasta validación con CAJ (no se inventan).
