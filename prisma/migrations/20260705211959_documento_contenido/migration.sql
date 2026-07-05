/*
  Warnings:

  - You are about to drop the column `urlArchivo` on the `Documento` table. All the data in the column will be lost.
  - Added the required column `contenido` to the `Documento` table without a default value. This is not possible if the table is not empty.
  - Added the required column `nombreArchivo` to the `Documento` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tamanioBytes` to the `Documento` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tipoMime` to the `Documento` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Documento" DROP COLUMN "urlArchivo",
ADD COLUMN     "contenido" BYTEA NOT NULL,
ADD COLUMN     "nombreArchivo" TEXT NOT NULL,
ADD COLUMN     "tamanioBytes" INTEGER NOT NULL,
ADD COLUMN     "tipoMime" TEXT NOT NULL;
