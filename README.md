# CAJ Biobío — Plataforma de Postulación

Plataforma web para gestionar postulaciones de práctica profesional a los Centros de Asistencia Jurídica (CAJ) de la Región del Biobío.

## Requisitos previos

- Node.js 20+
- Postgres (vía `docker compose up -d db`, que levanta el servicio `db` definido en `docker-compose.yml`)

## Puesta en marcha

```bash
# 1. Instalar dependencias
npm install

# 2. Configurar variables de entorno
cp .env.example .env
# Ajusta DATABASE_URL y SESSION_SECRET en .env si es necesario

# 3. Levantar la base de datos (si no tienes Postgres corriendo ya)
docker compose up -d db

# 4. Aplicar migraciones y cargar datos semilla
npx prisma migrate deploy
npx prisma db seed

# 5. Iniciar el servidor de desarrollo
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000) para ver la aplicación.

## Credenciales de demostración

El login es una ClaveÚnica **simulada**: se ingresa con RUT + nombre (sin
contraseña). El rol lo decide el servidor según la lista fija del seed
(`prisma/seed.ts`), no el usuario.

- **Encargado:** RUT `22.222.222-2` (cualquier nombre) → abre el panel del encargado.
- **Postulante:** cualquier RUT chileno válido distinto (ej. `11.111.111-1`, o el tuyo)
  → se crea/ingresa como postulante.

Para agregar más encargados, añade su RUT a la lista `encargados` en `prisma/seed.ts`
y vuelve a ejecutar `npx prisma db seed`.

## Tests

```bash
npm test
```

## Documentación adicional

Los documentos de diseño y planificación completos se encuentran en `docs/`.
