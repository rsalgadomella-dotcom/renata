# Login endurecido — ClaveÚnica simulada robusta

## Contexto

La plataforma CAJ Biobío (ver [Fase 1](2026-07-04-fase1-postulante-design.md) y
[Fase 2](2026-07-05-fase2-encargado-design.md) para stack y convenciones ya
establecidas) usa hoy un login de **ClaveÚnica simulada** con tres huecos de
seguridad:

1. **El cliente elige su propio rol.** `POST /api/auth/login` recibe `rol` desde el
   navegador y crea el usuario con ese rol → cualquiera puede entrar como
   `ENCARGADO`. Este es el hueco grave.
2. **El login auto-crea cualquier RUT** (`upsert`) sin validar formato ni dígito
   verificador.
3. **La sesión no expira del lado del servidor.** El token firmado no lleva
   expiración interna; solo la cookie dura 8h en el navegador. Un token filtrado
   sería válido indefinidamente.

Lo bueno se conserva: la cookie ya es `httpOnly`, `sameSite=lax`, y el token va
firmado con HMAC-SHA256 (no es solo base64).

Este trabajo es el **primer subsistema** del objetivo "hacer la plataforma de
verdad". El segundo subsistema (subida y almacenamiento real de documentos) se
diseñará por separado, en su propio ciclo spec → plan → implementación.

## Objetivo

Cerrar los tres huecos **sin cambiar el esquema de datos**: el rol lo decide el
servidor (no el navegador), se valida el RUT, y la sesión expira del lado del
servidor. Se conserva la experiencia de "Ingresar con ClaveÚnica (simulado)".

## Modelo de roles

- **Un solo flujo de ingreso.** No hay elección de rol en la UI.
- **Los encargados vienen pre-registrados en el seed** como filas `Usuario` con
  `rol = ENCARGADO` (lista fija). No se auto-crean nunca vía login.
- **Cualquier otro RUT válido se crea como `POSTULANTE`** la primera vez que
  ingresa (self-service, igual que un ciudadano cualquiera con ClaveÚnica).
- El rol de la sesión se **deriva de la fila `Usuario` en la base de datos**, no
  de lo que envíe el cliente.

## Alcance

- Un solo flujo de login; rol derivado de la BD.
- Validación de RUT chileno (formato + dígito verificador, módulo 11).
- Expiración de sesión del lado del servidor (dentro del token firmado).
- Encargados pre-registrados en `prisma/seed.ts`.
- Actualización de la UI de login (un solo botón, redirección según rol real).

### Fuera de alcance

- Subida y almacenamiento real de documentos (segundo subsistema, spec aparte).
- Fase 3 (dashboard de reportes).
- ClaveÚnica real (OAuth del Estado — requiere credenciales institucionales).
- Contraseñas propias / proveedores externos (Google, enlace mágico).
- Gestión de encargados desde la UI (alta/baja entre encargados).
- Rate limiting.

## Arquitectura

```
lib/rut.ts (nuevo)
  - normalizarRut(rut): string    // canónico: sin puntos, con guión, K mayúscula → "11111111-1"
  - rutEsValido(rut): boolean     // valida dígito verificador (módulo 11)

lib/session.ts (modificar)
  - SessionPayload gana `exp` (epoch ms)
  - createSessionToken fija exp = ahora + 8h
  - readSessionToken rechaza (null) si exp ausente o vencido

lib/services/authService.ts (modificar)
  - loginSimulado({ rut, nombre })   // YA NO recibe rol
      normaliza + valida RUT
      busca Usuario por rut
        existe   → lo devuelve (su rol de la BD manda)
        no existe → lo crea como POSTULANTE con `nombre`

app/api/auth/login/route.ts (modificar)
  - body { rut, nombre } (ignora cualquier `rol` del cliente)
  - RUT inválido o datos faltantes → 400
  - token con el rol REAL de la BD → cookie caj_session
  - responde { usuario }

app/login/page.tsx (modificar)
  - un solo botón "Ingresar"
  - redirige según el rol devuelto: ENCARGADO → /encargado, POSTULANTE → /postulacion

prisma/seed.ts (modificar)
  - crea 1-2 Usuario con rol ENCARGADO y RUTs conocidos (documentados en README)
  - incluye el RUT 22222222-2 usado en la verificación de Fase 2
  - NO toca los 128 consultorios
```

Principio de diseño (ya establecido en Fases 1-2): la UI nunca llama a Prisma
directamente, solo a través de la API route y `lib/services/*`.

## Flujo del login

```
Usuario ingresa RUT + nombre → POST /api/auth/login
  → normaliza + valida RUT (400 si inválido)
  → busca Usuario por RUT
       existe (postulante o encargado) → usa su rol de la BD
       no existe                       → crea POSTULANTE con nombre
  → crea token firmado { usuarioId, rol, exp = ahora + 8h }
  → setea cookie caj_session (httpOnly, sameSite=lax, maxAge 8h)
  → responde { usuario }
UI redirige: ENCARGADO → /encargado, POSTULANTE → /postulacion
```

El campo `nombre` se usa solo para crear postulantes nuevos; para un encargado ya
pre-registrado, se ignora (su nombre viene del seed).

## Manejo de errores

- RUT inválido (formato o dígito verificador) → `400 "RUT inválido"`.
- Falta `rut` o `nombre` → `400`.
- Token vencido, manipulado, o usuario inexistente → `401` en
  `/api/auth/session`; los guards existentes (`resolveEncargadoAccess`,
  guard de `/postulacion`) redirigen a `/login`.

## Testing

Mismo enfoque de Fases 1-2: Postgres real, sin mocks, TDD, **nunca borrar los 128
consultorios reales** en `beforeEach`/`afterEach`.

- `lib/rut.test.ts`: RUTs válidos e inválidos, dígito verificador `K`, formatos
  con y sin puntos/guión, dígito incorrecto.
- `lib/session.test.ts`: token válido; token manipulado (firma inválida); token
  **vencido** (`exp` en el pasado); token sin `exp`.
- `lib/services/authService.test.ts`: un encargado del seed conserva su rol al
  ingresar; un RUT nuevo se crea como `POSTULANTE`; el login **nunca** crea un
  `ENCARGADO`; nunca borra consultorios.
- Ruta de login: ignora el `rol` enviado por el cliente; responde `400` con RUT
  inválido; setea cookie con el rol real.
- Regresión: `npm test` completo en verde.

## Impacto en lo existente (a cuidar)

- Cualquier prueba o flujo que hoy inicie sesión enviando `rol=ENCARGADO` desde el
  cliente **dejará de funcionar** salvo que ese RUT esté en el seed como
  encargado. La verificación de Fase 2 usaba `22222222-2` como encargado → se
  incluye en el seed.
- Los guards (`resolveEncargadoAccess` y el de `/postulacion`) no cambian su
  interfaz; solo pasan a confiar en un token más seguro (con `exp`).
- Tras el cambio de `SessionPayload`, los tokens emitidos antes quedan inválidos:
  los usuarios activos deberán volver a ingresar una vez. Aceptable.
