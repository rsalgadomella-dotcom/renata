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

## Publicar en producción (Vercel + Neon)

La app es Next.js estándar y guarda todo (incluidos los documentos) en Postgres, así que
se puede desplegar en **Vercel** con una base **Neon** gratis.

1. **Subir el código a GitHub** (crear un repo y hacer push de esta rama/`main`).
2. **Base de datos:** crear un proyecto gratis en [neon.tech](https://neon.tech) y copiar
   su cadena de conexión (usar la variante *pooled* si se ofrece).
3. **Importar en Vercel:** en [vercel.com](https://vercel.com) → *Add New → Project* →
   importar el repo de GitHub.
4. **Variables de entorno en Vercel** (Project → Settings → Environment Variables):
   - `DATABASE_URL` = la cadena de Neon.
   - `SESSION_SECRET` = un texto largo aleatorio (p. ej. `openssl rand -base64 32`).
5. **Deploy.** Vercel corre `npm install` (que ejecuta `prisma generate` vía `postinstall`)
   y `next build`.
6. **Preparar la base una sola vez** (desde tu máquina, apuntando a Neon):

   ```bash
   DATABASE_URL="<cadena-de-neon>" npx prisma migrate deploy
   DATABASE_URL="<cadena-de-neon>" npx prisma db seed
   ```

### Advertencias importantes

- **Login simulado:** en una URL pública, cualquiera que use un RUT de encargado
  (por defecto `22.222.222-2`) entra al panel y ve datos y documentos de los postulantes.
  Para una demo está bien, pero cambia el/los RUT de encargado en `prisma/seed.ts` por
  valores no obvios y no difundas la URL abiertamente.
- Usa un `SESSION_SECRET` fuerte y distinto al de desarrollo.
- Los documentos se guardan como bytes en Postgres; con muchos/pesados archivos conviene
  migrar a almacenamiento de objetos (S3/Supabase), fuera del alcance actual.

## Documentación adicional

Los documentos de diseño y planificación completos se encuentran en `docs/`.
