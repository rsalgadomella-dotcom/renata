-- CreateEnum
CREATE TYPE "Rol" AS ENUM ('POSTULANTE', 'ENCARGADO');

-- CreateEnum
CREATE TYPE "EstadoPostulacion" AS ENUM ('PENDIENTE', 'ACEPTADO', 'RECHAZADO');

-- CreateTable
CREATE TABLE "Usuario" (
    "id" TEXT NOT NULL,
    "rut" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "rol" "Rol" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Postulante" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "apellido" TEXT NOT NULL,
    "fechaNacimiento" TIMESTAMP(3) NOT NULL,
    "domicilio" TEXT NOT NULL,
    "comuna" TEXT NOT NULL,
    "telefono" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "universidad" TEXT NOT NULL,
    "sede" TEXT NOT NULL,
    "situacionAcademica" TEXT NOT NULL,
    "anioEgreso" INTEGER,

    CONSTRAINT "Postulante_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Consultorio" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "comuna" TEXT NOT NULL,
    "direccion" TEXT NOT NULL,
    "horario" TEXT NOT NULL,
    "contacto" TEXT NOT NULL,

    CONSTRAINT "Consultorio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CupoConsultorio" (
    "id" TEXT NOT NULL,
    "consultorioId" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "cuposTotales" INTEGER NOT NULL,
    "cuposOcupados" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "CupoConsultorio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Postulacion" (
    "id" TEXT NOT NULL,
    "folio" TEXT NOT NULL,
    "postulanteId" TEXT NOT NULL,
    "cupoId" TEXT NOT NULL,
    "estado" "EstadoPostulacion" NOT NULL DEFAULT 'PENDIENTE',
    "enListaEspera" BOOLEAN NOT NULL DEFAULT false,
    "posicionEspera" INTEGER,
    "motivoRechazo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decididoAt" TIMESTAMP(3),
    "inicioFecha" TIMESTAMP(3),
    "inicioHora" TEXT,
    "inicioLugar" TEXT,

    CONSTRAINT "Postulacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Documento" (
    "id" TEXT NOT NULL,
    "postulacionId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "urlArchivo" TEXT NOT NULL,
    "verificado" BOOLEAN NOT NULL,
    "mensaje" TEXT NOT NULL,

    CONSTRAINT "Documento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_rut_key" ON "Usuario"("rut");

-- CreateIndex
CREATE UNIQUE INDEX "Postulante_usuarioId_key" ON "Postulante"("usuarioId");

-- CreateIndex
CREATE UNIQUE INDEX "CupoConsultorio_consultorioId_fecha_key" ON "CupoConsultorio"("consultorioId", "fecha");

-- CreateIndex
CREATE UNIQUE INDEX "Postulacion_folio_key" ON "Postulacion"("folio");

-- AddForeignKey
ALTER TABLE "Postulante" ADD CONSTRAINT "Postulante_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CupoConsultorio" ADD CONSTRAINT "CupoConsultorio_consultorioId_fkey" FOREIGN KEY ("consultorioId") REFERENCES "Consultorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Postulacion" ADD CONSTRAINT "Postulacion_postulanteId_fkey" FOREIGN KEY ("postulanteId") REFERENCES "Postulante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Postulacion" ADD CONSTRAINT "Postulacion_cupoId_fkey" FOREIGN KEY ("cupoId") REFERENCES "CupoConsultorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Documento" ADD CONSTRAINT "Documento_postulacionId_fkey" FOREIGN KEY ("postulacionId") REFERENCES "Postulacion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
